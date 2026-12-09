import { useEffect, useState } from "react";

export function useOffline() {
  const [status, setStatus] = useState("Préparation hors connexion");
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
      setStatus("Mode hors connexion indisponible");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: MessagePort | undefined;
    const verify = () => {
      if (stopped) return;
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      clearTimeout(timer);
      pending?.close();
      const channel = new MessageChannel();
      pending = channel.port1;
      channel.port1.onmessage = (e) => {
        clearTimeout(timer);
        channel.port1.close();
        if (!stopped)
          setStatus(
            e.data === true
              ? "Prêt hors connexion"
              : "Cache hors connexion incomplet",
          );
      };
      controller.postMessage({ type: "STATUS" }, [channel.port2]);
      timer = setTimeout(() => {
        channel.port1.close();
        if (!stopped) setStatus("Cache hors connexion non confirmé");
      }, 5000);
    };
    const changed = () => {
      if (!stopped) {
        setWaiting(null);
        verify();
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", changed);
    verify();
    navigator.serviceWorker
      .register(new URL("./service-worker.js", document.baseURI))
      .then((r) => {
        if (stopped) return;
        setWaiting(r.waiting);
        r.addEventListener("updatefound", () => {
          const worker = r.installing;
          worker?.addEventListener("statechange", () => {
            if (
              !stopped &&
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            )
              setWaiting(r.waiting);
            if (
              !stopped &&
              worker.state === "redundant" &&
              !navigator.serviceWorker.controller
            )
              setStatus("Installation hors connexion échouée");
          });
        });
        verify();
        void navigator.serviceWorker.ready.then(() => verify());
      })
      .catch(() => {
        if (!stopped && !navigator.serviceWorker.controller)
          setStatus("Installation hors connexion échouée");
      });
    return () => {
      stopped = true;
      pending?.close();
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", changed);
    };
  }, []);
  return { status, waiting };
}
