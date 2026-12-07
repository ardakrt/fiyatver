'use client';

import { useState, useEffect, useRef } from 'react';
import { Play, SquareTerminal, Loader2, DatabaseZap, CheckCircle2, BatteryCharging, ChevronRight, Square } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ScraperStreamEvent {
    event: string;
    data: string;
}

function parseScraperEvents(buffer: string): { events: ScraperStreamEvent[]; rest: string } {
    const events: ScraperStreamEvent[] = [];
    let remaining = buffer;

    while (true) {
        const boundaryIndex = remaining.indexOf('\n\n');
        if (boundaryIndex === -1) {
            break;
        }

        const rawEvent = remaining.slice(0, boundaryIndex);
        remaining = remaining.slice(boundaryIndex + 2);

        let eventName = 'message';
        const dataLines: string[] = [];

        for (const line of rawEvent.split('\n')) {
            if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
                continue;
            }

            if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trimStart());
            }
        }

        if (dataLines.length > 0) {
            events.push({ event: eventName, data: dataLines.join('\n') });
        }
    }

    return { events, rest: remaining };
}

interface LogEntry {
    text: string;
    time: string;
}

function makeLogEntry(text: string): LogEntry {
    return { text, time: new Date().toTimeString().slice(0, 8) };
}

export default function ScraperManagementPage() {
    const [status, setStatus] = useState<'IDLE' | 'FETCHING' | 'IMPORTING' | 'DONE' | 'ERROR'>('IDLE');
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [progress, setProgress] = useState({ current: 0, total: 33 });
    const logEndRef = useRef<HTMLDivElement>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const stopRequestedRef = useRef(false);

    const isRunning = status === 'FETCHING' || status === 'IMPORTING';

    const appendLog = (text: string) => {
        setLogs(prev => [...prev, makeLogEntry(text)]);
    };

    const stopBot = async () => {
        if (!isRunning) return;
        stopRequestedRef.current = true;
        abortControllerRef.current?.abort();
        setStatus('IDLE');
        appendLog('--- SİSTEM KULLANICI TARAFINDAN İPTAL EDİLDİ ---');
        try {
            await fetch('/api/admin/scraper/stop', { method: 'POST' });
        } catch (e) {
            console.error(e);
        }
    };

    const handleScraperEvent = (eventName: string, rawData: string) => {
        let data = rawData;
        try {
            data = JSON.parse(rawData) as string;
        } catch {
            data = rawData;
        }

        if (eventName === 'log') {
            appendLog(data);
            return;
        }

        if (eventName === 'total') {
            const total = Number.parseInt(data, 10);
            if (!Number.isNaN(total)) {
                setProgress(prev => ({ ...prev, total }));
            }
            return;
        }

        if (eventName === 'progress') {
            appendLog(data);
            setProgress(prev => ({ ...prev, current: prev.current + 1 }));
            return;
        }

        if (eventName === 'import_log') {
            setStatus('IMPORTING');
            appendLog(`[DB] ${data}`);
            return;
        }

        if (eventName === 'import_done') {
            return;
        }

        if (eventName === 'done') {
            setStatus('DONE');
            appendLog('--- SİSTEM AKTARIMI GÜVENLE TAMAMLANDI ---');
            return;
        }

        if (eventName === 'error') {
            setStatus('ERROR');
            appendLog(`[SİSTEM HATASI]: ${data || 'Bilinmeyen Hata'}`);
        }
    };

    const readScraperStream = async (stream: ReadableStream<Uint8Array>, signal: AbortSignal) => {
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        try {
            while (!signal.aborted) {
                const { done, value } = await reader.read();
                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
                const parsed = parseScraperEvents(buffer);
                buffer = parsed.rest;

                for (const event of parsed.events) {
                    handleScraperEvent(event.event, event.data);
                }
            }
        } finally {
            reader.releaseLock();
        }
    };

    const startBot = async () => {
        if (isRunning) return;

        stopRequestedRef.current = false;
        const abortController = new AbortController();
        abortControllerRef.current = abortController;

        setStatus('FETCHING');
        setLogs([makeLogEntry('--- OTOMASYON BAŞLATILDI ---')]);
        setProgress({ current: 0, total: 33 });

        try {
            const response = await fetch('/api/admin/scraper/run', {
                method: 'POST',
                headers: {
                    Accept: 'text/event-stream',
                },
                signal: abortController.signal,
            });

            if (!response.ok) {
                const message = response.status === 403
                    ? 'İstek aynı origin üzerinden gelmelidir.'
                    : `HTTP ${response.status}`;
                throw new Error(message);
            }

            if (!response.body) {
                throw new Error('Akış başlatılamadı.');
            }

            await readScraperStream(response.body, abortController.signal);

            if (!stopRequestedRef.current) {
                setStatus(currentStatus => (
                    currentStatus === 'ERROR' || currentStatus === 'DONE'
                        ? currentStatus
                        : 'DONE'
                ));
            }
        } catch (error) {
            if (abortController.signal.aborted || stopRequestedRef.current) {
                return;
            }

            const message = error instanceof Error ? error.message : 'Bilinmeyen Hata';
            setStatus('ERROR');
            appendLog(`[SİSTEM HATASI]: ${message}`);
        } finally {
            if (abortControllerRef.current === abortController) {
                abortControllerRef.current = null;
            }
        }
    };

    useEffect(() => {
        if (logEndRef.current) {
            logEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [logs]);

    useEffect(() => {
        return () => {
            stopRequestedRef.current = true;
            abortControllerRef.current?.abort();
        };
    }, []);

    const percentage = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

    return (
        <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em', background: 'linear-gradient(45deg, #fff, #999)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', margin: 0 }}>
                        FiyatVer Bot Yönetimi
                    </h1>
                    <p style={{ color: '#888', marginTop: '0.5rem', fontSize: '1.05rem' }}>
                        Yapay zeka odaklı bayi tarama motorunu ve veritabanı senkronizasyonunu başlatın.
                    </p>
                </div>

                {isRunning ? (
                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={stopBot}
                        style={{
                            padding: '0.8rem 1.5rem',
                            background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                            color: '#fff',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            fontSize: '1rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            boxShadow: '0 10px 25px -5px rgba(239, 68, 68, 0.5)',
                            transition: 'all 0.3s ease'
                        }}
                    >
                        <Square size={20} fill="currentColor" />
                        Taramayı Durdur
                    </motion.button>
                ) : (
                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={startBot}
                        style={{
                            padding: '0.8rem 1.5rem',
                            background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                            color: '#fff',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            fontSize: '1rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            boxShadow: '0 10px 25px -5px rgba(59, 130, 246, 0.5)',
                            transition: 'all 0.3s ease'
                        }}
                    >
                        <Play size={20} fill="currentColor" />
                        Sistemi Başlat
                    </motion.button>
                )}
            </div>

            {/* Status Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>

                {/* Phase 1 Card */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                    style={{
                        background: 'rgba(25, 25, 25, 0.4)',
                        backdropFilter: 'blur(12px)',
                        border: `1px solid ${status === 'FETCHING' ? 'rgba(59,130,246,0.5)' : status === 'IMPORTING' || status === 'DONE' ? 'rgba(16,185,129,0.3)' : 'rgba(255,255,255,0.05)'}`,
                        borderRadius: '20px',
                        padding: '1.5rem',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                >
                    {status === 'FETCHING' && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: 'linear-gradient(90deg, transparent, #3b82f6, transparent)', animation: 'pulse-x 2s infinite' }} />}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ background: status === 'FETCHING' ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.05)', padding: '0.6rem', borderRadius: '10px' }}>
                                <BatteryCharging size={24} color={status === 'FETCHING' ? '#3b82f6' : '#888'} />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: status === 'FETCHING' ? '#fff' : '#ccc' }}>1. Scrapling Veri Çekimi</h3>
                        </div>
                        {status === 'IMPORTING' || status === 'DONE' ? <CheckCircle2 size={24} color="#10b981" /> : status === 'FETCHING' ? <Loader2 size={24} className="animate-spin" color="#3b82f6" /> : <ChevronRight size={20} color="#555" />}
                    </div>

                    <div style={{ marginTop: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#888', marginBottom: '0.5rem' }}>
                            <span>Algılanan Markalar</span>
                            <span>{progress.current} / {progress.total} Tamamlandı</span>
                        </div>
                        <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${percentage}%` }}
                                transition={{ type: 'spring', stiffness: 50 }}
                                style={{ height: '100%', background: 'linear-gradient(90deg, #3b82f6, #60a5fa)', borderRadius: '4px' }}
                            />
                        </div>
                    </div>
                </motion.div>

                {/* Phase 2 Card */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                    style={{
                        background: 'rgba(25, 25, 25, 0.4)',
                        backdropFilter: 'blur(12px)',
                        border: `1px solid ${status === 'IMPORTING' ? 'rgba(16,185,129,0.5)' : status === 'DONE' ? 'rgba(16,185,129,0.3)' : 'rgba(255,255,255,0.05)'}`,
                        borderRadius: '20px',
                        padding: '1.5rem',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                >
                    {status === 'IMPORTING' && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: 'linear-gradient(90deg, transparent, #10b981, transparent)', animation: 'pulse-x 2s infinite' }} />}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ background: status === 'IMPORTING' ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.05)', padding: '0.6rem', borderRadius: '10px' }}>
                                <DatabaseZap size={24} color={status === 'IMPORTING' ? '#10b981' : '#888'} />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: status === 'IMPORTING' || status === 'DONE' ? '#fff' : '#ccc' }}>2. Prisma DB Senkronizasyonu</h3>
                        </div>
                        {status === 'DONE' ? <CheckCircle2 size={24} color="#10b981" /> : status === 'IMPORTING' ? <Loader2 size={24} className="animate-spin" color="#10b981" /> : <ChevronRight size={20} color="#555" />}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: '#777', lineHeight: '1.5' }}>
                        Çekilen tüm fiyatlar tarihsel olarak kaydedilir. Fiyatlarda değişim olan araçlara (Zam/İndirim) geçmiş veri logu atılır.
                    </p>
                </motion.div>
            </div>

            {/* Terminal Window */}
            <motion.div
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                style={{
                    background: '#0a0a0a',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                }}
            >
                {/* Terminal Header */}
                <div style={{ background: '#171717', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <SquareTerminal size={18} color="#888" />
                    <span style={{ fontSize: '0.85rem', color: '#888', fontFamily: 'monospace' }}>terminal ~ fiyatver/bot-engine</span>
                </div>

                {/* Scrollable Terminal Content */}
                <div style={{ height: '400px', overflowY: 'auto', padding: '1rem', fontFamily: '"JetBrains Mono", "Fira Code", monospace', fontSize: '0.85rem', color: '#a3a3a3', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <AnimatePresence>
                        {logs.length === 0 && <div style={{ color: '#555', fontStyle: 'italic' }}>Sistem hazır. Başlamak için &quot;Sistemi Başlat&quot; butonuna tıklayın.</div>}
                        {logs.map((log, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                style={{
                                    color: log.text.includes('HATA') || log.text.includes('ERROR') ? '#ef4444' :
                                        log.text.includes('BAŞARILI') || log.text.includes('TAMAMLANDI') ? '#10b981' :
                                            log.text.includes('[DB]') || log.text.includes('YENİ FİYAT') ? '#3b82f6' : '#a3a3a3',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-all'
                                }}
                            >
                                <span style={{ opacity: 0.5, marginRight: '0.5rem' }}>{log.time}</span>
                                {log.text}
                            </motion.div>
                        ))}
                    </AnimatePresence>
                    <div ref={logEndRef} />
                </div>
            </motion.div>
        </div>
    );
}
