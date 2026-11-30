// ── Cámara (RTSP → HLS vía camera-gateway) embebida en el panel de Agentes ──
const { useRef, useState, useEffect } = React;

function CameraFeed({ src }) {
  const videoRef = useRef(null);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let hls;
    let cancelled = false;
    setError(false);

    const onFatal = () => { if (!cancelled) setError(true); };

    // hls.js primero: algunos Chrome (ej. ChromeOS) dicen soportar HLS nativo pero
    // con este live de baja latencia quedan en negro sin disparar 'error'.
    // El nativo queda solo para navegadores sin MSE (Safari iOS).
    if (window.Hls && window.Hls.isSupported()) {
      hls = new window.Hls({
        liveSyncDurationCount: 1,
        liveMaxLatencyDurationCount: 3,
        maxLiveSyncPlaybackRate: 1.2,
        backBufferLength: 2,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(window.Hls.Events.ERROR, (_evt, data) => { if (data.fatal) onFatal(); });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      video.addEventListener('error', onFatal);
    } else {
      setError(true);
    }

    return () => {
      cancelled = true;
      video.removeEventListener('error', onFatal);
      if (hls) hls.destroy();
    };
  }, [src, retryTick]);

  // Si el video deja de avanzar (stream congelado sin evento de error), forzar reintento
  useEffect(() => {
    if (error) return;
    let lastTime = -1;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      if (video.currentTime === lastTime) setError(true);
      lastTime = video.currentTime;
    }, 15_000);
    return () => clearInterval(id);
  }, [error, retryTick]);

  // Si se cae el stream, reintentar cada 10s
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setRetryTick((x) => x + 1), 10_000);
    return () => clearTimeout(id);
  }, [error]);

  return (
    <div className="cam-feed">
      <video ref={videoRef} autoPlay muted playsInline />
      {error && <div className="cam-feed-overlay">Cámara no disponible · reintentando…</div>}
    </div>
  );
}

Object.assign(window, { CameraFeed });
