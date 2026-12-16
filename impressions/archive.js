// Store compressed PNGs verbatim in a standard ZIP. Release each canvas before drawing the next.
const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let i=0;i<8;i++) value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
});
async function imageZip(count,makePage) {
  const files=[],directory=[];
  let offset=0,length=0;
  for(let i=0;i<count;i++) {
    const png=await makePage(i);
    const name=new TextEncoder().encode("impressions-"+String(i+1).padStart(3,"0")+".png");
    let crc=0xffffffff;
    for (const byte of new Uint8Array(await png.arrayBuffer())) crc=(crc>>>8)^crcTable[(crc^byte)&255];
    const entry=new DataView(new ArrayBuffer(30));
    entry.setUint32(0,0x04034b50,true);
    entry.setUint16(4,20,true);
    entry.setUint16(12,33,true);
    entry.setUint32(14,~crc,true);
    entry.setUint32(18,png.size,true);
    entry.setUint32(22,png.size,true);
    entry.setUint16(26,name.length,true);
    files.push(entry,name,png);
    const central=new DataView(new ArrayBuffer(46));
    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    new Uint8Array(central.buffer,6,26).set(new Uint8Array(entry.buffer,4));
    central.setUint32(42,offset,true);
    directory.push(central,name);
    offset+=30+name.length+png.size;
    length+=46+name.length;
    if (offset+length>0xffffffff || count>65535) throw Error("图片包过大，请下载全部表格。");
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,count,true);
  end.setUint16(10,count,true);
  end.setUint32(12,length,true);
  end.setUint32(16,offset,true);
  return new Blob([...files,...directory,end],{type:"application/zip"});
}
