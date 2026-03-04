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
    <main className="app">
      <header className="header">
        <h1>Event Admin</h1>
        <p>
          {loading
            ? "Checking registration..."
            : registration
              ? "Verify participant details"
              : "Align the QR code within the scanner frame"}
        </p>
      </header>

      {!registration && (
        <div className="scanner-container">
          <video ref={videoRef} className="video-feed" />
          <div className="scanner-overlay">
            <div className="scan-box">
              <div className="corner corner-tl" />
              <div className="corner corner-tr" />
              <div className="corner corner-bl" />
              <div className="corner corner-br" />
              <div className="scanning-line" />
            </div>
          </div>
        </div>
      )}

      {registration && (
        <div className="info-card">
          <div className="profile-image-container">
            <img
              src={registration.id_card_url}
              alt="Profile"
              className="profile-image"
            />
          </div>
          <div className="details">
            <h2>{registration.name}</h2>
            <div
              className={`status-tag ${registration.attended ? "attended" : "pending"}`}
            >
              <div className="dot" />
              {registration.attended ? "Already Attended" : "Not Checked In"}
            </div>

            <div className="actions">
              {!registration.attended && (
                <button className="primary-btn" onClick={markAsAttended}>
                  Confirm Entry
                </button>
              )}
              <button className="secondary-btn" onClick={reset}>
                Scan Next
              </button>
            </div>
          </div>
        </div>
      )}

      {!registration && (
        <div className="status-badge" style={{ marginTop: "2rem" }}>
          <div className="pulse" />
          <span>{loading ? "Processing..." : "Scanner Ready"}</span>
        </div>
      )}
    </main>
  );
}
