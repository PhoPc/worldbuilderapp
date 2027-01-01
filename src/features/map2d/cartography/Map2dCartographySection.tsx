import { memo, useState } from 'react';
import { Compass, Route, Waves } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import { CartoStampControls } from './CartoStampControls';
import { CoastlineControls } from './CoastlineControls';
import { PathToolControls } from './PathToolControls';

export const Map2dCartographySection = memo(function Map2dCartographySection() {
  const { t } = useTranslation();
  const activeTool = useMap2dStore((s) => s.activeTool);
  const setActiveTool = useMap2dStore((s) => s.setActiveTool);
  const [coastOpen, setCoastOpen] = useState(false);

  const isPath = activeTool === 'path';
  const isStamp = activeTool === 'cartoStamp';

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <h3 className="wb-section-title">{t('carto.sectionTitle')}</h3>

      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          data-testid="btn-tool-path"
          onClick={() => {
            setCoastOpen(false);
            setActiveTool('path');
          }}
          className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-1 py-1.5 text-[10px] font-medium transition-colors ${
            isPath && !coastOpen
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Route className="h-3.5 w-3.5 text-accent" />
          <span className="truncate">{t('carto.toolPath')}</span>
        </button>

        <button
          type="button"
          data-testid="btn-tool-coastline"
          onClick={() => setCoastOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-1 py-1.5 text-[10px] font-medium transition-colors ${
            coastOpen
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Waves className="h-3.5 w-3.5 text-accent" />
          <span className="truncate">{t('carto.toolCoast')}</span>
        </button>

        <button
          type="button"
          data-testid="btn-tool-cartostamp"
          onClick={() => {
            setCoastOpen(false);
            setActiveTool('cartoStamp');
          }}
          className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-1 py-1.5 text-[10px] font-medium transition-colors ${
            isStamp && !coastOpen
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-accent" />
          <span className="truncate">{t('carto.toolStamps')}</span>
        </button>
      </div>

      {coastOpen ? (
        <CoastlineControls />
      ) : isPath ? (
        <PathToolControls />
      ) : isStamp ? (
        <CartoStampControls />
      ) : null}
    </section>
  );
});
