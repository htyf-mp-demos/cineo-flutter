/** 窗口逻辑坐标矩形。 */
export interface Rect { left: number; top: number; right: number; bottom: number }
/** 只移动与胶囊在两个轴上相交的元素；无效数据不改变布局。返回向下位移（逻辑点）。 */
export function capsuleOffset(element: Rect, capsule: Rect | null, gap = 8): number {
  if (!capsule || ![capsule.left,capsule.top,capsule.right,capsule.bottom,element.left,element.top,element.right,element.bottom].every(Number.isFinite) || capsule.right <= capsule.left || capsule.bottom <= capsule.top || element.right <= element.left || element.bottom <= element.top) return 0;
  const blocked = {left:capsule.left-gap,top:capsule.top-gap,right:capsule.right+gap,bottom:capsule.bottom+gap};
  return element.left < blocked.right && element.right > blocked.left && element.top < blocked.bottom && element.bottom > blocked.top ? blocked.bottom - element.top : 0;
}

/** Remove the navigation scene's measured translation while retaining system-safe-area position. */
export function sceneMeasurementOffset(scene:{x:number;y:number}, app:{x:number;y:number}, insets:{left:number;top:number}):{x:number;y:number} {
 return {x:scene.x-app.x-insets.left,y:scene.y-app.y-insets.top};
}
export function measuredRectInWindow(measured:{x:number;y:number}, size:{width:number;height:number}, offset:{x:number;y:number}):Rect {
 const left=measured.x-offset.x,top=measured.y-offset.y;
 return {left,top,right:left+size.width,bottom:top+size.height};
}

/** 优先在同一行向左避让胶囊；左侧空间不足时沿用向下避让。 */
export function capsulePlacement(element:Rect,capsule:Rect|null,leftLimit?:number,gap=8):{x:number;y:number} {
 const y=capsuleOffset(element,capsule,gap);
 if(y===0||!capsule||leftLimit===undefined||!Number.isFinite(leftLimit))return {x:0,y};
 const x=capsule.left-gap-element.right;
 return x<0&&element.left+x>=leftLimit?{x,y:0}:{x:0,y};
}
