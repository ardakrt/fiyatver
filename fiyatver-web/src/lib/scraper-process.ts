import { spawn, type ChildProcess } from 'node:child_process';

interface ActiveScraperJob {
    pythonProcess: ChildProcess | null;
    importProcess: ChildProcess | null;
    aborted: boolean;
}

const globalForScraper = globalThis as unknown as {
    __fiyatverActiveScraperJob?: ActiveScraperJob | null;
};

export function isScraperRunning(): boolean {
    return Boolean(globalForScraper.__fiyatverActiveScraperJob);
}

export function startScraperJob(): ActiveScraperJob | null {
    if (globalForScraper.__fiyatverActiveScraperJob) {
        return null;
    }
    const job: ActiveScraperJob = {
        pythonProcess: null,
        importProcess: null,
        aborted: false,
    };
    globalForScraper.__fiyatverActiveScraperJob = job;
    return job;
}

export function finishScraperJob(job: ActiveScraperJob) {
    if (globalForScraper.__fiyatverActiveScraperJob === job) {
        globalForScraper.__fiyatverActiveScraperJob = null;
    }
}

function killProcessTree(child: ChildProcess | null): Promise<void> {
    if (!child || child.exitCode !== null || child.killed || !child.pid) {
        return Promise.resolve();
    }

    const pid = child.pid;

    if (process.platform === 'win32') {
        return new Promise((resolve) => {
            const killer = spawn('taskkill', ['/F', '/PID', String(pid), '/T'], {
                windowsHide: true,
            });
            killer.on('error', () => {
                try {
                    child.kill('SIGTERM');
                } catch {
                    // ignore
                }
                resolve();
            });
            killer.on('close', () => resolve());
        });
    }

    try {
        process.kill(-pid, 'SIGTERM');
    } catch {
        try {
            child.kill('SIGTERM');
        } catch {
            // ignore
        }
    }
    return Promise.resolve();
}

export async function stopActiveScraperJob(): Promise<boolean> {
    const job = globalForScraper.__fiyatverActiveScraperJob;
    if (!job) {
        return false;
    }

    job.aborted = true;
    await Promise.all([
        killProcessTree(job.pythonProcess),
        killProcessTree(job.importProcess),
    ]);
    globalForScraper.__fiyatverActiveScraperJob = null;
    return true;
}
