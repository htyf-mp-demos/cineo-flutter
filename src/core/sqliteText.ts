/** SQLite UTF-8 BINARY/NOCASE 对有效文本按码点排序；NOCASE 仅折叠 ASCII。 */
export function compareSqliteText(a:string,b:string,noCase=false):number {
 const points=(value:string)=>Array.from(value,character=>{const code=character.codePointAt(0)!;return noCase&&code>=65&&code<=90?code+32:code;});
 const left=points(a),right=points(b),length=Math.min(left.length,right.length);
 for(let i=0;i<length;i++)if(left[i]!==right[i])return left[i]-right[i];
 return left.length-right.length;
}
