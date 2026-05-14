import React, { createContext, useContext, useState } from "react";
import type { Tour } from "@workspace/api-client-react";

interface TourContextValue {
  receivedTour: Tour | null;
  setReceivedTour: (tour: Tour | null) => void;
}

const TourContext = createContext<TourContextValue>({
  receivedTour: null,
  setReceivedTour: () => {},
});

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [receivedTour, setReceivedTour] = useState<Tour | null>(null);

  return (
    <TourContext.Provider value={{ receivedTour, setReceivedTour }}>
      {children}
    </TourContext.Provider>
  );
}

export function useTour() {
  return useContext(TourContext);
}
