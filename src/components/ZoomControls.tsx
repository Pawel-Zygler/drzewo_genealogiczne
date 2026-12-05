import Icon from './Icon';

type Props = {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
};

/**
 * Zoom buttons floating in the bottom-left corner of the tree. The person panel
 * opens on the right (a bottom sheet on phones), so it never covers them.
 */
export default function ZoomControls({ zoom, onZoomIn, onZoomOut, onFit }: Props) {
  return (
    <div className="alt-zoom" role="group" aria-label="Powiększenie drzewa">
      <button onClick={onZoomIn} aria-label="Powiększ" title="Powiększ"><Icon name="plus" /></button>
      <span aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button onClick={onZoomOut} aria-label="Pomniejsz" title="Pomniejsz"><Icon name="minus" /></button>
      <button className="alt-zoom-fit" onClick={onFit} aria-label="Dopasuj do ekranu" title="Dopasuj do ekranu"><Icon name="fit" /></button>
    </div>
  );
}
