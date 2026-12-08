import { canvasDimensions, messages, type Dimensions, type Scale } from './logic';

export async function makePng(svg: Blob, size: Dimensions, scale: Scale, signal: AbortSignal): Promise<Blob> {
  const { width, height } = canvasDimensions(size.width, size.height, scale);
  signal.throwIfAborted();
  const image = new Image();
  const url = URL.createObjectURL(svg);
  const releaseImage = () => {
    if (!image.hasAttribute('src')) return;
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  };
  signal.addEventListener('abort', releaseImage, { once: true });
  const canvas = document.createElement('canvas');
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();

    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(messages.png);
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error(messages.png));
      }, 'image/png');
    });
    signal.throwIfAborted();
    return blob;
  } finally {
    signal.removeEventListener('abort', releaseImage);
    releaseImage();
    canvas.width = canvas.height = 0;
  }
}

export function createDownloads(container: HTMLElement) {
  const urls = new Map<string, number>();

  function release(url: string) {
    window.clearTimeout(urls.get(url));
    urls.delete(url);
    URL.revokeObjectURL(url);
  }

  return {
    save(blob: Blob, filename: string) {
      const url = URL.createObjectURL(blob);
      // Let the browser consume the activated link before releasing its URL.
      urls.set(url, window.setTimeout(() => release(url), 1000));
      const link = document.createElement('a');
      link.hidden = true;
      link.href = url;
      link.download = filename;
      container.append(link);
      link.click();
      link.remove();
    },
    dispose() {
      for (const url of urls.keys()) release(url);
    },
  };
}
