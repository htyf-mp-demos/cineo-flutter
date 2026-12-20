import {maximizeMiniPlayer,miniPlayerLayout,resizeMiniPlayer} from '../src/ui/miniPlayerGeometry';

test('浮窗使用视频比例，保持安全边距',()=>{
 const wide=miniPlayerLayout({width:400,height:800},16/9,1);
 expect(wide.width).toBe(340);expect(wide.height).toBe(191.25);expect(wide.x).toBe(44);expect(wide.y).toBe(504.75);
 const portrait=miniPlayerLayout({width:400,height:800},9/16,1,{x:-100,y:999});
 expect(portrait.height).toBeCloseTo(604.44,2);expect(portrait.x).toBe(12);expect(portrait.y).toBeCloseTo(183.56,2);
});

test('双指缩放限制在源应用范围并跟随手指移动',()=>{
 const viewport={width:400,height:800},initial=miniPlayerLayout(viewport,16/9,1,{x:30,y:300});
 const smaller=resizeMiniPlayer(viewport,16/9,initial,{x:100,y:100},{x:80,y:150},.1);
 expect(smaller.scale).toBe(.65);expect(smaller.x).toBe(12);expect(smaller.y).toBe(350);
 const larger=resizeMiniPlayer(viewport,16/9,initial,{x:100,y:100},{x:500,y:900},4);
 expect(larger.width).toBe(376);expect(larger.x).toBe(12);expect(larger.y).toBe(576.5);
 const expanded=maximizeMiniPlayer(viewport,16/9,smaller);expect(expanded.width).toBe(376);expect(expanded.x).toBe(12);expect(expanded.y).toBe(350);
});
