/** 原播放器垂直滑动的亮度/音量范围，亮度仅显示应用内指示值。 */
export function adjustPlayerLevel(current:number,deltaY:number,minimum:number):number {
 return Math.max(minimum,Math.min(1,current-deltaY/100));
}
/** 原播放器每 10 逻辑点横向位移调整一秒。 */
export function horizontalSeekDelta(deltaX:number):number { return Math.sign(deltaX)*Math.round(Math.abs(deltaX)/10); }
