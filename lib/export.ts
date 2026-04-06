export interface ExportOptions {
  canvas: HTMLCanvasElement;
  duration?: number;
  fps?: number;
  format?: 'webm' | 'mp4';
  audioBitsPerSecond?: number;
  videoBitsPerSecond?: number;
  audioStream?: MediaStream;
}

export function exportPNG(canvas: HTMLCanvasElement, filename = 'y2k-export.png') {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function startRecording(options: ExportOptions): {
  stop: () => Promise<Blob>;
  mediaRecorder: MediaRecorder;
} {
  const { canvas, format = 'webm', videoBitsPerSecond = 8_000_000, audioStream } = options;

  const canvasStream = canvas.captureStream(60);

  let combinedStream: MediaStream;
  if (audioStream) {
    const audioTracks = audioStream.getAudioTracks();
    combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);
  } else {
    combinedStream = canvasStream;
  }

  const mimeType = format === 'webm' ? 'video/webm;codecs=vp9' : 'video/webm';
  const mediaRecorder = new MediaRecorder(combinedStream, {
    mimeType: MediaRecorder.isTypeSupported(mimeType) ? mimeType : 'video/webm',
    videoBitsPerSecond,
  });

  const chunks: Blob[] = [];
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  mediaRecorder.start(100);

  return {
    mediaRecorder,
    stop: () =>
      new Promise<Blob>((resolve) => {
        mediaRecorder.onstop = () => {
          resolve(new Blob(chunks, { type: 'video/webm' }));
        };
        mediaRecorder.stop();
      }),
  };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
}
