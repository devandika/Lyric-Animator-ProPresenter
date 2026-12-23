import { useState, useEffect, lazy, Suspense } from "react";
import { ProPresenterLiveApp } from "./components/ProPresenterLiveApp";
import { ProjectorOutputView } from "./components/ProjectorOutputView";
import { IdentifyOverlayView } from "./components/IdentifyOverlayView";
import { MobileRemoteView } from "./components/MobileRemoteView";
import { ErrorBoundary } from "./components/ErrorBoundary";

const LazyMotionStudioView = lazy(() =>
  import("./components/motion/MotionStudioView").then((m) => ({
    default: m.MotionStudioView
  }))
);

const LazyMotionRenderWorkerView = lazy(() =>
  import("./components/motion/MotionRenderWorkerView").then((m) => ({
    default: m.MotionRenderWorkerView
  }))
);

export default function App() {
  const [currentHash, setCurrentHash] = useState(() => window.location.hash || "");

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentHash(window.location.hash || "");
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const urlParams = new URLSearchParams(window.location.search);
  const modeParam = urlParams.get("mode");
  const outputIdParam = urlParams.get("outputId") || "";

  if (modeParam === "identify") {
    return <IdentifyOverlayView />;
  }

  if (modeParam === "motion-render-worker") {
    return (
      <ErrorBoundary>
        <Suspense fallback={null}>
          <LazyMotionRenderWorkerView />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (modeParam === "motion-studio") {
    return (
      <ErrorBoundary>
        <Suspense
          fallback={
            <div style={{ display: "grid", placeItems: "center", height: "100vh", background: "#0b0e14", color: "#94a3b8" }}>
              Memuat Motion Lyric Studio...
            </div>
          }
        >
          <LazyMotionStudioView />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (modeParam === "projector") {
    return <ProjectorOutputView outputId={outputIdParam} />;
  }

  if (modeParam === "live-popout") {
    return <ProjectorOutputView isPopout outputId={outputIdParam} />;
  }

  if (
    currentHash === "#/remote" ||
    currentHash.startsWith("#/remote") ||
    modeParam === "remote"
  ) {
    return <MobileRemoteView />;
  }

  return <ProPresenterLiveApp />;
}
