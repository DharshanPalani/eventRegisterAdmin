import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";

import "./App.css";
import supabase from "./supabase";

type Registration = {
  id: string;
  name: string;
  attended: boolean;
  id_card_url: string;
};

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<any>(null);

  const [scannedId, setScannedId] = useState<string>("");
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    startScanner();

    return () => {
      stopScanner();
    };
  }, []);

  const startScanner = async () => {
    const reader = new BrowserMultiFormatReader();

    if (videoRef.current) {
      controlsRef.current = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        async (result) => {
          if (result && !scannedId) {
            const text = result.getText();
            stopScanner();
            setScannedId(text);
            await fetchRegistration(text);
          }
        },
      );
    }
  };

  const stopScanner = () => {
    controlsRef.current?.stop();

    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
    }
  };

  const fetchRegistration = async (id: string) => {
    setLoading(true);

    const { data, error } = await supabase
      .from("registrations")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      console.error(error);
      alert("Registration not found");
      setLoading(false);
      return;
    }

    setRegistration(data);
    setLoading(false);
  };

  const markAsAttended = async () => {
    if (!registration) return;

    const { error } = await supabase
      .from("registrations")
      .update({ attended: true })
      .eq("id", registration.id);

    if (error) {
      console.error(error);
      alert("Failed to update attendance");
      return;
    }

    alert("Marked as attended ✅");

    setRegistration({ ...registration, attended: true });
  };

  const reset = () => {
    setScannedId("");
    setRegistration(null);
    startScanner();
  };

  return (
    <div style={{ textAlign: "center", marginTop: "20px" }}>
      <h2>Event Check-In</h2>

      {!registration && <video ref={videoRef} style={{ width: "400px" }} />}

      {loading && <p>Checking registration...</p>}

      {registration && (
        <div>
          <h3>{registration.name}</h3>
          <p>Attended: {registration.attended ? "Yes" : "No"}</p>

          <img src={registration.id_card_url} alt="Profile" />

          {!registration.attended && (
            <button onClick={markAsAttended}>Mark as Attended</button>
          )}

          <br />
          <br />
          <button onClick={reset}>Scan Next</button>
        </div>
      )}
    </div>
  );
}
