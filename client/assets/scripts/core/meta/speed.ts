// 2 倍速的时长（docs/01 4.24，economy.json 的 speed；照竞品 Hungry Birds core/meta/speed.ts）：第 unlock 关开放，
// 第 freeUntil 关（含）以前随便用；之后按局内真正开着的秒数扣。看广告、金币各加一段，不过期、可以叠加。
// level 一律传玩家的进度关（重玩旧关、每日挑战也按进度算）。没配 speed 的游戏没有 2 倍。
import type { EconomyConfig } from '../config';
import type { SaveData } from './save';

/** 开放了没有 */
export function isOpen(eco: EconomyConfig, level: number): boolean {
  return !!eco.speed && level >= eco.speed.unlock;
}

/** 还在随便用的那几关 */
export function isFree(eco: EconomyConfig, level: number): boolean {
  return !!eco.speed && level <= eco.speed.freeUntil;
}

/** 还剩几秒 */
export function left(save: SaveData): number {
  return Math.max(0, save.speedSeconds ?? 0);
}

/** 现在开得了吗（没开放、没时长都不行） */
export function usable(save: SaveData, eco: EconomyConfig, level: number): boolean {
  return isOpen(eco, level) && (isFree(eco, level) || left(save) > 0);
}

/** 这一刻局内几倍：玩家开着、而且开得了 */
export function factor(save: SaveData, eco: EconomyConfig, level: number): 1 | 2 {
  return save.speedOn && usable(save, eco, level) ? 2 : 1;
}

/** 开着走了 dt 秒（真实秒数）：免费的不扣；这一下扣完了返回 true，并自动关掉 */
export function run(save: SaveData, eco: EconomyConfig, level: number, dt: number): boolean {
  if (factor(save, eco, level) === 1 || isFree(eco, level)) return false;
  save.speedSeconds = Math.max(0, left(save) - dt);
  if (save.speedSeconds > 0) return false;
  save.speedOn = false;
  return true;
}

/** 看完广告：加一段，顺手开上 */
export function addAd(save: SaveData, eco: EconomyConfig): void {
  if (!eco.speed) return;
  save.speedSeconds = left(save) + eco.speed.adSeconds;
  save.speedOn = true;
}

/** 金币买一段，顺手开上；金币不够返回 false */
export function buy(save: SaveData, eco: EconomyConfig): boolean {
  if (!eco.speed || save.coins < eco.speed.coinPrice) return false;
  save.coins -= eco.speed.coinPrice;
  save.speedSeconds = left(save) + eco.speed.coinSeconds;
  save.speedOn = true;
  return true;
}
