import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Heart, Lock, Pause, Play, RotateCcw, Star, Volume2, VolumeX } from "lucide-react";
import { createGame, initialHud, type ActionName, type GameApi, type Hud } from "@/game/engine";

export function StarGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameApi | null>(null);
  const [hud, setHud] = useState<Hud>(initialHud);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createGame(canvas, setHud);
    gameRef.current = game;
    return () => game.destroy();
  }, []);

  const hold = (name: ActionName) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      gameRef.current?.setAction(name, true);
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      gameRef.current?.setAction(name, false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    },
    onPointerCancel: () => gameRef.current?.setAction(name, false),
  });

  const blurClick = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  return (
    <main className="game-root relative h-dvh w-full overflow-hidden bg-bg text-fg">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="天星星镜桥救援" />

      {hud.mode !== "title" && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 md:p-4">
          <div className="hud-pill pointer-events-auto flex items-center gap-3 px-3 py-2">
            <div className="flex items-center gap-1" aria-label={`生命 ${hud.hearts}`}>
              {Array.from({ length: hud.maxHearts }, (_, i) => (
                <Heart
                  key={i}
                  className={i < hud.hearts ? "size-5 fill-primary text-primary" : "size-5 text-muted"}
                  aria-hidden
                />
              ))}
            </div>
            <div className="flex items-center gap-1" aria-label={`彩虹能量 ${hud.charge}，已救 ${hud.rescued}`}>
              {Array.from({ length: 5 }, (_, i) => (
                <Star
                  key={i}
                  className={i < hud.charge ? "size-4 fill-gold text-gold" : "size-4 text-muted"}
                  aria-hidden
                />
              ))}
              <span className="ml-1 text-sm font-bold">已救 {hud.rescued}</span>
            </div>
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="hud-pill hidden px-4 py-2 text-center md:block">
              <p className="font-display text-lg leading-none">{hud.levelName}</p>
            </div>
            <button
              type="button"
              className="hud-pill flex size-11 items-center justify-center"
              aria-label={hud.muted ? "打开声音" : "关闭声音"}
              onClick={blurClick(() => gameRef.current?.toggleMute())}
            >
              {hud.muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>
            {hud.mode === "play" && (
              <button
                type="button"
                className="hud-pill flex size-11 items-center justify-center"
                aria-label="暂停"
                onClick={blurClick(() => gameRef.current?.pause())}
              >
                <Pause className="size-5" />
              </button>
            )}
          </div>
        </header>
      )}

      {hud.mode === "play" && hud.rainbow > 0 && (
        <div className="pointer-events-none absolute top-16 right-3 left-3 z-10 md:top-20 md:right-auto md:left-4 md:w-64">
          <div className="hud-pill px-3 py-2">
            <div className="mb-1 flex items-center justify-between text-sm font-bold">
              <span>彩虹无敌</span>
              <span>{Math.ceil(hud.rainbow)} 秒</span>
            </div>
            <div className="meter h-2 overflow-hidden rounded-full bg-border" style={{ ["--p" as string]: (hud.rainbow / 15) * 100 }}>
              <span />
            </div>
          </div>
        </div>
      )}

      {hud.mode === "play" && hud.hint && (
        <p className="hud-pill pointer-events-none absolute top-16 left-1/2 z-10 max-w-xs -translate-x-1/2 px-4 py-2 text-center text-sm font-bold">
          {hud.hint}
        </p>
      )}

      {hud.mode === "title" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto p-4 md:justify-start md:pl-10">
          <section className="chrome w-full max-w-md p-5 md:p-6">
            <p className="text-center text-sm font-bold tracking-widest text-primary">Y2K 云端横板</p>
            <h1 className="font-display text-center text-4xl leading-tight text-fg">天星星：镜桥救援</h1>
            <p className="mt-2 text-center text-sm leading-relaxed text-muted">
              在云上城堡的虹桥间奔跑。救出被困的彩色星星，集满五颗会变成彩虹，无敌 15 秒。终点把五颗星星装进玻璃瓶，镜子出现后走过去，就到下一关。
            </p>
            <button type="button" className="btn-candy mt-4 w-full" onClick={blurClick(() => gameRef.current?.start(Math.max(0, Math.min(2, hud.unlocked - 1))))}>
              开始冒险
            </button>
            <ul className="mt-4 flex flex-col gap-2">
              {hud.names.map((name, i) => {
                const locked = i >= hud.unlocked;
                return (
                  <li key={name}>
                    <button
                      type="button"
                      disabled={locked}
                      className="btn-ghost flex w-full items-center gap-3 px-4 text-left"
                      onClick={blurClick(() => gameRef.current?.start(i))}
                    >
                      <span className="font-display text-lg text-primary">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{name}</span>
                        <span className="block truncate text-sm text-muted">{hud.blurbs[i]}</span>
                      </span>
                      {locked ? <Lock className="size-4 text-muted" aria-label="未解锁" /> : <span className="text-sm text-muted">最佳 {hud.best[i] ?? 0}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-center text-sm text-muted">A / D 或方向键移动 · 空格 / W / K 跳跃 · 手机点屏幕按钮</p>
          </section>
        </div>
      )}

      {(hud.mode === "pause" || hud.mode === "over" || hud.mode === "ending") && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-bg/50 p-4">
          <section className="chrome w-full max-w-sm p-6 text-center">
            <h2 className="font-display text-3xl">
              {hud.mode === "pause" ? "暂停" : hud.mode === "over" ? "掉下云端了" : "三面镜子都亮了"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {hud.mode === "pause"
                ? hud.levelName
                : hud.mode === "over"
                  ? "机关还在闪。再试一次，星星会重新被困住。"
                  : `你救出了这一路的星星，天星星把它们留在玻璃瓶里。本关最佳 ${hud.best[2] ?? 0} 颗。`}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {hud.mode === "pause" && (
                <button type="button" className="btn-candy inline-flex items-center justify-center gap-2" onClick={blurClick(() => gameRef.current?.resume())}>
                  <Play className="size-5" /> 继续
                </button>
              )}
              {hud.mode !== "ending" && (
                <button type="button" className="btn-ghost inline-flex items-center justify-center gap-2" onClick={blurClick(() => gameRef.current?.retry())}>
                  <RotateCcw className="size-5" /> 重试本关
                </button>
              )}
              {hud.mode === "ending" && (
                <button type="button" className="btn-candy" onClick={blurClick(() => gameRef.current?.start(0))}>
                  再走一趟
                </button>
              )}
              <button type="button" className="btn-ghost" onClick={blurClick(() => gameRef.current?.title())}>
                回到标题
              </button>
            </div>
          </section>
        </div>
      )}

      {hud.mode === "play" && (
        <div className="touch-dock pointer-events-none absolute inset-x-0 bottom-0 z-20 items-end justify-between gap-3 p-4 pb-6">
          <div className="pointer-events-auto flex gap-2">
            <button type="button" className="hud-pill size-14 text-xl font-bold" aria-label="向左" {...hold("left")}>
              左
            </button>
            <button type="button" className="hud-pill size-14 text-xl font-bold" aria-label="向右" {...hold("right")}>
              右
            </button>
          </div>
          <button type="button" className="btn-candy pointer-events-auto size-16 text-lg" aria-label="跳跃" {...hold("jump")}>
            跳
          </button>
        </div>
      )}
    </main>
  );
}
