import { useState, useCallback } from 'react';

export interface ViewportState {
  zoom: number;
  offset: { x: number; y: number };
  isDragging: boolean;
  lastMousePos: { x: number; y: number };
}

export const useViewport = () => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });

  const handleMouseMove = useCallback(
    (e: React.MouseEvent, onDirectionMove?: (mousePos: { x: number; y: number }) => void) => {
      if (isDragging) {
        setOffset((prev) => ({
          x: prev.x + (e.clientX - lastMousePos.x),
          y: prev.y + (e.clientY - lastMousePos.y),
        }));
        setLastMousePos({ x: e.clientX, y: e.clientY });
      } else if (onDirectionMove) {
        onDirectionMove({ x: e.clientX, y: e.clientY });
      }
    },
    [isDragging, lastMousePos]
  );

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();

    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    setZoom((prevZoom) => {
      const newZoom = Math.min(Math.max(prevZoom + (e.deltaY > 0 ? -0.1 : 0.1), 0.2), 5);

      setOffset((prevOffset) => {
        const imageX = (mouseX - prevOffset.x) / prevZoom;
        const imageY = (mouseY - prevOffset.y) / prevZoom;

        return {
          x: mouseX - imageX * newZoom,
          y: mouseY - imageY * newZoom,
        };
      });

      return newZoom;
    });
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 2) {
      e.preventDefault();
      setIsDragging(true);
      setLastMousePos({ x: e.clientX, y: e.clientY });
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const resetViewport = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setIsDragging(false);
  }, []);

  const zoomIn = useCallback(() => {
    setZoom((prev) => Math.min(prev + 0.2, 5));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((prev) => Math.max(prev - 0.2, 0.2));
  }, []);

  return {
    zoom,
    offset,
    isDragging,
    handleMouseMove,
    handleWheel,
    handleMouseDown,
    handleMouseUp,
    resetViewport,
    zoomIn,
    zoomOut,
  };
};
