'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Activity, AlertTriangle, FileText, Trash2, RefreshCw } from 'lucide-react';
import { fetchLogs, clearLogs } from './actions';

export default function LogsClient() {
    const [logType, setLogType] = useState<'combined' | 'error'>('combined');
    const [clearing, setClearing] = useState(false);

    const {
        data: logs = [],
        isLoading,
        isValidating,
        mutate,
    } = useSWR<string[]>(
        ['admin-logs', logType],
        async ([, type]: [string, 'combined' | 'error']) => {
            const response = await fetchLogs(type, 200);
            if (response.error) {
                throw new Error(response.error);
            }
            return response.data ?? [];
        },
        { revalidateOnFocus: false }
    );

    const loading = isLoading || isValidating || clearing;

    const handleClearLogs = async () => {
        if (!confirm(`${logType === 'error' ? 'Hata' : 'Tüm'} loglarını temizlemek istediğinize emin misiniz?`)) return;
        setClearing(true);
        try {
            const result = await clearLogs(logType);
            if (result.success) {
                await mutate([], { revalidate: false });
            } else {
                alert(result.error);
            }
        } finally {
            setClearing(false);
        }
    };

    // Log satırını renklendirme helper function
    const parseLogLine = (line: string) => {
        if (line.includes('ERROR:')) return 'text-red-500 font-medium';
        if (line.includes('WARN:')) return 'text-yellow-500';
        if (line.includes('[PRISMA][SLOW-QUERY]')) return 'text-orange-400';
        if (line.includes('INFO:')) return 'text-blue-400';
        return 'text-zinc-300';
    };

    return (
        <div className="p-6 max-w-7xl mx-auto dark:text-zinc-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Activity className="text-amber-500" />
                        Sistem Logları
                    </h1>
                    <p className="text-sm text-zinc-500 mt-1">Uygulama hatalarını ve performans uyarılarını izleyin.</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setLogType('combined')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm transition-colors ${logType === 'combined' ? 'bg-zinc-800 text-white shadow' : 'bg-transparent text-zinc-400 hover:bg-zinc-800/50'}`}
                    >
                        <FileText size={16} /> Tüm Loglar
                    </button>
                    <button
                        onClick={() => setLogType('error')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm transition-colors ${logType === 'error' ? 'bg-red-500/10 text-red-500 shadow border border-red-500/20' : 'bg-transparent text-zinc-400 hover:bg-zinc-800/50'}`}
                    >
                        <AlertTriangle size={16} /> Hatalar
                    </button>
                </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden flex flex-col h-[70vh]">
                {/* Toolbar */}
                <div className="bg-zinc-950 px-4 py-3 flex items-center justify-between border-b border-zinc-800">
                    <div className="text-xs text-zinc-500 font-mono tracking-wider uppercase">
                        ~/logs/{logType}.log
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void mutate()}
                            disabled={loading}
                            className="p-1.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition"
                            title="Yenile"
                            aria-label="Logları yenile"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                        </button>
                        <button
                            onClick={handleClearLogs}
                            disabled={loading || logs.length === 0}
                            className="p-1.5 text-red-400 hover:text-red-300 rounded hover:bg-red-400/10 transition disabled:opacity-50"
                            title="Temizle"
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                </div>

                {/* Terminal View */}
                <div className="flex-1 overflow-x-auto overflow-y-auto bg-black p-4 font-mono text-sm">
                    {loading && logs.length === 0 ? (
                        <div className="flex items-center justify-center h-full text-zinc-600">Yükleniyor...</div>
                    ) : logs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-zinc-600 gap-2">
                            <FileText size={40} className="opacity-20" />
                            <p>Log dosyası boş.</p>
                        </div>
                    ) : (
                        <div className="flex flex-col">
                            {logs.map((line, i) => (
                                <div key={i} className={`whitespace-nowrap py-0.5 ${parseLogLine(line)}`}>
                                    {line}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
