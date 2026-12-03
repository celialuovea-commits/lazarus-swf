import {
  Code2,
  Columns2,
  Ghost,
  Hand,
  Microscope,
  Monitor,
  ScanLine,
  Smartphone,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';

export type WorkspaceView = 'stage' | 'code' | 'autopsy';
export type StageLayout = 'split' | 'ghost' | 'native' | 'mobile';

interface ToolStripProps {
  workspaceView: WorkspaceView;
  onChangeWorkspaceView: (v: WorkspaceView) => void;
  stageLayout: StageLayout;
  onChangeStageLayout: (l: StageLayout) => void;
  xray: boolean;
  onToggleXray: () => void;
  touchHud: boolean;
  onToggleTouchHud: () => void;
  muted: boolean;
  onToggleMuted: () => void;
}

export function ToolStrip({
  workspaceView,
  onChangeWorkspaceView,
  stageLayout,
  onChangeStageLayout,
  xray,
  onToggleXray,
  touchHud,
  onToggleTouchHud,
  muted,
  onToggleMuted,
}: ToolStripProps) {
  const toolBtn = (active: boolean, activeClass = 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200') =>
    `flex h-9 w-9 items-center justify-center rounded border transition cursor-pointer ${
      active
        ? activeClass
        : 'border-transparent bg-transparent text-zinc-400 hover:border-[#322d46] hover:bg-[#1e1b2c] hover:text-zinc-200'
    }`;

  return (
    <aside
      aria-label="Flash Studio Tool Strip"
      className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-[#2c273b] bg-[#13111a] py-2 select-none"
    >
      <div className="flex flex-col items-center gap-1.5">
        <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          View
        </span>
        <button
          type="button"
          className={toolBtn(workspaceView === 'stage')}
          onClick={() => onChangeWorkspaceView('stage')}
          title="Resurrection Stage (Split / Ghost / Native)"
        >
          <Monitor className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(workspaceView === 'code')}
          onClick={() => onChangeWorkspaceView('code')}
          title="Code & Spec Inspector (Live Editable HTML5 + React + ActionScript)"
        >
          <Code2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(workspaceView === 'autopsy')}
          onClick={() => onChangeWorkspaceView('autopsy')}
          title="Binary Tag Autopsy & Compatibility Audit"
        >
          <Microscope className="h-4 w-4" />
        </button>

        <div className="my-1.5 h-px w-7 bg-[#2c273b]" />

        <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          Stage
        </span>
        <button
          type="button"
          className={toolBtn(workspaceView === 'stage' && stageLayout === 'split')}
          onClick={() => {
            onChangeWorkspaceView('stage');
            onChangeStageLayout('split');
          }}
          title="Split Compare: Ghost (Ruffle) vs Resurrected (Native HTML5)"
        >
          <Columns2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(
            workspaceView === 'stage' && stageLayout === 'ghost',
            'border-purple-400/60 bg-purple-500/20 text-purple-200',
          )}
          onClick={() => {
            onChangeWorkspaceView('stage');
            onChangeStageLayout('ghost');
          }}
          title="The Ghost Only (Original SWF in Ruffle WASM)"
        >
          <Ghost className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(workspaceView === 'stage' && stageLayout === 'native')}
          onClick={() => {
            onChangeWorkspaceView('stage');
            onChangeStageLayout('native');
          }}
          title="The Resurrected Only (Zero-Ruffle Native HTML5)"
        >
          <Zap className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(
            workspaceView === 'stage' && stageLayout === 'mobile',
            'border-amber-400/60 bg-amber-500/20 text-amber-200',
          )}
          onClick={() => {
            onChangeWorkspaceView('stage');
            onChangeStageLayout('mobile');
          }}
          title="Mobile Touch Viewport Preview"
        >
          <Smartphone className="h-4 w-4" />
        </button>

        <div className="my-1.5 h-px w-7 bg-[#2c273b]" />

        <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          Mods
        </span>
        <button
          type="button"
          className={toolBtn(xray, 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200')}
          onClick={onToggleXray}
          title="Toggle X-Ray Vector Bounds & Button Hitboxes"
        >
          <ScanLine className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(touchHud, 'border-amber-400/70 bg-amber-500/20 text-amber-200')}
          onClick={onToggleTouchHud}
          title="Toggle On-Stage Mobile Touch Controls HUD"
        >
          <Hand className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={toolBtn(muted, 'border-rose-400/60 bg-rose-500/20 text-rose-200')}
          onClick={onToggleMuted}
          title={muted ? 'Unmute Resurrected Web Audio' : 'Mute Resurrected Web Audio'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      <div
        className="rounded border border-[#2c273b] bg-[#1a1726] px-1 py-0.5 font-mono text-[9px] text-zinc-500"
        title="Macromedia Flash 8 Dark Halloween Shell"
      >
        F8
      </div>
    </aside>
  );
}
