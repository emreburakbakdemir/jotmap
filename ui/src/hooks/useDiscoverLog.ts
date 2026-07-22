import { useState, useEffect, useRef } from 'react';

const MAX_CLIENT_LINES = 1000;

// Tails /api/discover/log/stream for projectId, which carries output from
// both manual and watch-mode discovery runs — regardless of which browser
// tab (if any) actually triggered a given run.
export function useDiscoverLog(projectId: string | null): string[] {
    const [lines, setLines] = useState<string[]>([]);
    const projectIdRef = useRef(projectId);
    projectIdRef.current = projectId;

    useEffect(() => {
        setLines([]);
        if (!projectId) return;

        const es = new EventSource(`/api/discover/log/stream?project_id=${encodeURIComponent(projectId)}`);

        es.addEventListener('line', e => {
            let text = '';
            try {
                text = (JSON.parse(e.data as string).text as string) ?? '';
            } catch { /* ignore parse error */ }
            const parts = text.split('\n').map(s => s.trim()).filter(Boolean);
            if (parts.length === 0) return;
            setLines(prev => {
                const next = [...prev, ...parts];
                return next.length > MAX_CLIENT_LINES ? next.slice(next.length - MAX_CLIENT_LINES) : next;
            });
        });

        return () => es.close();
    }, [projectId]);

    return lines;
}
