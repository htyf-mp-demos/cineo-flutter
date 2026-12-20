/** 对齐 Flutter 标准最大宽度网格及影片自定义比例网格的列数公式。 */
export function gridColumns(availableWidth:number,maxExtent:number,spacing:number,customRatio:boolean):number {
 const width=Number.isFinite(availableWidth)?Math.max(0,availableWidth):0;
 const count=Math.max(1,Math.ceil((width+(customRatio?spacing:0))/(maxExtent+spacing)));
 return customRatio?Math.min(100,count):count;
}
