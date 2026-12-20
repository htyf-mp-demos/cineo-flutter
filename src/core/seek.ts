/** 相对跳转按源播放器约束在 0 与已知视频时长之间，单位为秒。 */
export function seekPositionBy(position:number,offset:number,duration:number):number {
 const target=Math.max(0,position+offset);
 return duration>0?Math.min(target,duration):target;
}
