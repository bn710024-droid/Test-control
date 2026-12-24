// ───────────── Lecture d'une vidéo choisie : durée, dimensions, image d'aperçu

export type PickedVideo = { file: File; url: string; duration: number; width: number; height: number; poster: Blob | null; posterUrl: string | null };

export function readVideo(file: File): Promise<PickedVideo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let done = false;
    const fail = () => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      reject(new Error('Cette vidéo n’est pas lisible par ce navigateur. Préférez un fichier MP4 (H.264).'));
    };
    const finish = (poster: Blob | null) => {
      if (done) return;
      done = true;
      resolve({
        file,
        url,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth,
        height: video.videoHeight,
        poster,
        posterUrl: poster ? URL.createObjectURL(poster) : null,
      });
    };
    // L'image d'aperçu est prise dans la vidéo elle-même, 720 px de côté au plus.
    const snap = () => {
      try {
        const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return finish(null);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), 'image/webp', 0.82);
      } catch {
        finish(null);
      }
    };
    video.onerror = fail;
    video.onloadeddata = () => {
      const at = Math.min(0.8, (Number.isFinite(video.duration) ? video.duration : 1) * 0.25);
      if (at <= 0.05) return snap();
      video.onseeked = snap;
      video.currentTime = at;
    };
    window.setTimeout(() => (video.videoWidth ? finish(null) : fail()), 9000);
    video.src = url;
  });
}
