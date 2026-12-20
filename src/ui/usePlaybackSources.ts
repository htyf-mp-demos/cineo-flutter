import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import type { DownloadTask } from '../core/downloadManager';
import { downloads, localPlaybackUrl } from '../platform/downloads';

/** 普通播放先匹配原始地址，再匹配过滤地址。下载页只能打开指定任务。 */
export function cachedTask(mediaId: string, urls: string[], taskId?: string) {
  if (Platform.OS !== 'android') return;
  try {
    const tasks = downloads
      .list()
      .filter(
        t =>
          t.mediaId === mediaId &&
          t.status === 'completed' &&
          t.outputPath?.endsWith('/index.m3u8'),
      );
    if (taskId !== undefined) return tasks.find(t => t.id === taskId);
    for (const url of [...urls].reverse()) {
      const task = tasks.find(t => t.sourceUrl === url);
      if (task) return task;
    }
  } catch {
    /* 缓存索引损坏时普通入口仍可在线播放。 */
  }
}

/** 按播放轮次校验文件，过期结果不进入播放器。离线地址仅存在于本次运行的内存中。 */
export function usePlaybackSources(
  mediaId: string,
  remote: string[],
  cycle: number,
  taskId?: string,
  skipCache = false,
) {
  const task = useMemo(
    () => (skipCache ? undefined : cachedTask(mediaId, remote, taskId)),
    [mediaId, remote, cycle, taskId, skipCache],
  );
  const [checked, setChecked] = useState<{
    task: DownloadTask;
    url?: string;
  }>();
  useEffect(() => {
    if (!task) return;
    let live = true;
    const timeout = setTimeout(() => {
      live = false;
      setChecked({ task });
    }, 12000);
    localPlaybackUrl(task)
      .then(url => {
        clearTimeout(timeout);
        if (live) setChecked({ task, url });
      })
      .catch(() => {
        clearTimeout(timeout);
        if (live) setChecked({ task });
      });
    return () => {
      clearTimeout(timeout);
      live = false;
    };
  }, [task]);
  return useMemo(() => {
    const waiting = !!task && checked?.task !== task;
    const local = task && checked?.task === task ? checked.url : undefined;
    const urls = waiting
      ? []
      : taskId !== undefined
        ? local
          ? [local]
          : []
        : local
          ? [local, ...remote]
          : remote;
    return { waiting, urls, local };
  }, [checked, task, taskId, remote]);
}
