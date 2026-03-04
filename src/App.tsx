import { useEffect, useRef } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import "./App.css";
export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();

    const start = async () => {
      if (videoRef.current) {
        controlsRef.current = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result) {
              const text = result.getText();

              controlsRef.current?.stop();

              const stream = videoRef.current?.srcObject as MediaStream;
              stream?.getTracks().forEach((track) => track.stop());

              alert(`Scanned QR: ${text}`);
            }
          },
        );
      }
    };

    start();

    return () => {
      controlsRef.current?.stop();

      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <div style={{ textAlign: "center", marginTop: "20px" }}>
      <h2>Scan QR Code</h2>
      <video ref={videoRef} style={{ width: "400px" }} />
    </div>
  );
}
