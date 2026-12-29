import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { errorMessage } from '../api/client';

interface Props {
  onScan: (code: string) => void;
  unsupportedMessage: string;
}

// BarcodeDetector belum tersedia di semua browser dan tipe DOM.
interface ScannerWindow extends Window {
  BarcodeDetector?: new (options: { formats: string[] }) => {
    detect(video: HTMLVideoElement): Promise<{ rawValue: string }[]>;
  };
}

export default function BarcodeScanner({ onScan, unsupportedMessage }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraError, setCameraError] = useState('');
  const handleScan = useEffectEvent(onScan);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;

    const startCamera = async () => {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (stopped) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = camera;
      video.srcObject = stream;
      await video.play();
      if (stopped) return;

      const { BarcodeDetector } = window as ScannerWindow;
      if (!BarcodeDetector) {
        setCameraError(unsupportedMessage);
        return;
      }
      const detector = new BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'],
      });
      let detecting = false;
      timer = window.setInterval(async () => {
        if (video.readyState < 2 || detecting) return;
        detecting = true;
        try {
          const [code] = await detector.detect(video);
          if (!stopped && code?.rawValue) handleScan(code.rawValue);
        } catch {
          // Coba lagi pada frame berikutnya.
        } finally {
          detecting = false;
        }
      }, 350);
    };

    startCamera().catch((err: unknown) => {
      if (!stopped) setCameraError('Tidak dapat mengakses kamera: ' + errorMessage(err));
    });
    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [unsupportedMessage]);

  return (
    <>
      <video
        ref={videoRef}
        className="w-full h-60 bg-ink/10 rounded-2xl object-cover"
        playsInline
        muted
      />
      {cameraError && (
        <p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl">{cameraError}</p>
      )}
    </>
  );
}
