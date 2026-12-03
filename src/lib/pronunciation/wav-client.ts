// Browser-only conversion; Azure short-audio REST accepts 16 kHz mono 16-bit PCM WAV.
export async function audioBlobToWav(blob:Blob):Promise<Blob> {
  const context=new AudioContext();
  try {
    const decoded=await context.decodeAudioData(await blob.arrayBuffer());
    const frames=Math.ceil(decoded.duration*16000);
    const offline=new OfflineAudioContext(1,frames,16000);
    const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
    const rendered=await offline.startRendering();const samples=rendered.getChannelData(0);
    const buffer=new ArrayBuffer(44+samples.length*2);const view=new DataView(buffer);
    const write=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
    write(0,'RIFF');view.setUint32(4,36+samples.length*2,true);write(8,'WAVE');write(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);
    view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
    write(36,'data');view.setUint32(40,samples.length*2,true);
    for(let i=0;i<samples.length;i++){const value=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,value<0?value*0x8000:value*0x7fff,true);}
    return new Blob([buffer],{type:'audio/wav'});
  } finally {await context.close();}
}
