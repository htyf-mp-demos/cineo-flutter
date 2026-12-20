import React,{useEffect,useMemo,useState} from 'react';
import {Image,ScrollView,StyleSheet,Text,View} from 'react-native';
import {marked,type Token,type Tokens} from 'marked';
import {decode} from 'html-entities';

/** 发布说明只在小程序内打开 HTTP(S) 链接，不执行 Markdown 中的 HTML。 */
function Inline({tokens,open}:{tokens:Token[];open:(url:string)=>void}){
 return <>{tokens.map((token,index)=>{
  const childTokens='tokens' in token&&Array.isArray(token.tokens)?token.tokens:undefined;
  const children=childTokens?<Inline tokens={childTokens} open={open}/>:decode('text' in token&&typeof token.text==='string'?token.text:'');
  switch(token.type){
   case 'link': {const href=decode((token as Tokens.Link).href);return /^https?:\/\//i.test(href)?<Text key={index} accessibilityRole="link" style={styles.link} onPress={()=>open(href)}>{children}</Text>:<Text key={index}>{children}</Text>;}
   case 'strong':return <Text key={index} style={styles.strong}>{children}</Text>;
   case 'em':return <Text key={index} style={styles.em}>{children}</Text>;
   case 'del':return <Text key={index} style={styles.del}>{children}</Text>;
   case 'codespan':return <Text key={index} style={styles.inlineCode}>{(token as Tokens.Codespan).text}</Text>;
   case 'br':return '\n';
   case 'image':return <Text key={index}>{(token as Tokens.Image).text}</Text>;
   case 'html':return <Text key={index}>{decode(token.raw)}</Text>;
   default:return <Text key={index}>{children}</Text>;
  }
 })}</>;
}
function MarkdownImage({token}:{token:Tokens.Image}){
 const [failed,setFailed]=useState(false),uri=decode(token.href);
 useEffect(()=>setFailed(false),[uri]);
 if(failed||!/^https?:\/\//i.test(uri))return <Text style={styles.text}>{token.text}</Text>;
 return <Image accessibilityLabel={token.text||'更新日志图片'} source={{uri}} style={styles.image} resizeMode="contain" onError={()=>setFailed(true)}/>;
}
function Blocks({tokens,open}:{tokens:Token[];open:(url:string)=>void}){
 return <>{tokens.map((token,index)=>{
  switch(token.type){
   case 'space':case 'def':return null;
   case 'heading':{const value=token as Tokens.Heading;return <Text key={index} accessibilityRole="header" style={[styles.heading,value.depth===1?styles.h1:value.depth===2?styles.h2:styles.h3]}><Inline tokens={value.tokens} open={open}/></Text>;}
   case 'paragraph':case 'text':{const value=token as Tokens.Paragraph|Tokens.Text;const children=value.tokens??[{type:'text',raw:value.text,text:value.text}];if(children.length===1&&children[0].type==='image')return <MarkdownImage key={index} token={children[0] as Tokens.Image}/>;return <Text key={index} style={styles.text}><Inline tokens={children} open={open}/></Text>;}
   case 'blockquote':return <View key={index} style={styles.quote}><Blocks tokens={(token as Tokens.Blockquote).tokens} open={open}/></View>;
   case 'code':return <ScrollView key={index} horizontal style={styles.code}><Text selectable style={styles.codeText}>{(token as Tokens.Code).text}</Text></ScrollView>;
   case 'hr':return <View key={index} style={styles.rule}/>;
   case 'list':{const list=token as Tokens.List;return <View key={index} style={styles.list}>{list.items.map((item,itemIndex)=><View key={itemIndex} style={styles.listRow}><Text style={styles.bullet}>{list.ordered?`${Number(list.start||1)+itemIndex}.`:'•'}</Text><View style={styles.listBody}>{item.task&&<Text style={styles.text}>{item.checked?'☑':'☐'} </Text>}<Blocks tokens={item.tokens} open={open}/></View></View>)}</View>;}
   case 'table':{const table=token as Tokens.Table;return <ScrollView key={index} horizontal><View style={styles.table}>{[table.header,...table.rows].map((row,rowIndex)=><View key={rowIndex} style={styles.tableRow}>{row.map((cell,cellIndex)=><View key={cellIndex} style={styles.cell}><Text style={[styles.text,rowIndex===0&&styles.strong,cell.align&&{textAlign:cell.align}]}><Inline tokens={cell.tokens} open={open}/></Text></View>)}</View>)}</View></ScrollView>;}
   case 'html':return <Text key={index} style={styles.text}>{decode(token.raw)}</Text>;
   default:return <Text key={index} style={styles.text}>{decode(token.raw)}</Text>;
  }
 })}</>;
}
/** 只解析并渲染原生控件，不把远端内容作为 HTML 交给 WebView。 */
export function ReleaseMarkdown({notes,open}:{notes:string;open:(url:string)=>void}){
 const tokens=useMemo(()=>marked.lexer(notes),[notes]);
 return <View style={styles.blocks}><Blocks tokens={tokens} open={open}/></View>;
}
const styles=StyleSheet.create({blocks:{gap:9},text:{color:'#ACA9A4',lineHeight:23},heading:{color:'#F8F7F4',fontWeight:'800',marginTop:8},h1:{fontSize:22},h2:{fontSize:20},h3:{fontSize:17},strong:{fontWeight:'700'},em:{fontStyle:'italic'},del:{textDecorationLine:'line-through'},inlineCode:{color:'#F8F7F4',backgroundColor:'#38383A',fontFamily:'monospace'},link:{color:'#FFC467',textDecorationLine:'underline'},list:{gap:5},listRow:{flexDirection:'row',alignItems:'flex-start',gap:8},listBody:{flex:1,gap:5},bullet:{color:'#FFC467',lineHeight:23,minWidth:12},quote:{borderLeftWidth:3,borderLeftColor:'#5C5650',paddingLeft:12,gap:6},code:{backgroundColor:'#38383A',borderRadius:6,padding:10},codeText:{color:'#F8F7F4',fontFamily:'monospace',lineHeight:20},rule:{height:StyleSheet.hairlineWidth,backgroundColor:'#5C5650',marginVertical:5},table:{borderLeftWidth:1,borderTopWidth:1,borderColor:'#5C5650'},tableRow:{flexDirection:'row'},cell:{minWidth:100,borderRightWidth:1,borderBottomWidth:1,borderColor:'#5C5650',padding:8},image:{width:'100%',height:160,backgroundColor:'#1C1C1E'}});
