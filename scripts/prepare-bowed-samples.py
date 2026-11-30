#!/usr/bin/env python3
"""Reproduce the compact CC0 bowed bank with Python 3, NumPy and ffmpeg."""
import concurrent.futures
import hashlib
import io
import json
import pathlib
import subprocess
import urllib.parse
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parents[1] / "public/samples/bowed-2026a"
RATE = 22050
SOURCES = {
    "violin": ("sgossner/VSCO-2-CE", "440300901dfe9275fd84e0b7763af1f8443ae62e", "VSCO 2 Community Edition, Solo Violin; Sam Gossner, Simon Dalzell and contributors"),
    "bass": ("sfzinstruments/karoryfer.meatbass", "ac9e859564bda286ab5ec672d00ff1aa2fef2895", "Meatbass by Karoryfer/Drogomir Smolken; recorded by Ludwik Zamenhof"),
}
ENTRIES = []
for label, midi in [('G3',55),('C4',60),('E4',64),('G4',67),('C5',72),('G5',79),('E6',88),('C7',96)]:
    ENTRIES.append(('violin','arco',midi,'Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_'+label+'_f.wav',55 if midi==55 else None))
for label, midi in [('G3',55),('E4',64),('C5',72),('G5',79),('E6',88),('C7',96)]:
    ENTRIES.append(('violin','pizz',midi,'Strings/Solo Violin/Pizz/LLVln_Pizz_'+label+('_f.wav' if label=='C7' else '_f_RR1.wav'),55 if midi==55 else None))
for label,midi in [('a0',21),('eb1',27),('a1',33),('eb2',39),('a2',45),('eb3',51),('a3',57)]:
    ENTRIES.append(('bass','arco',midi,'Samples/arco_looped/'+label+'_vl3_down.wav',None))
for label,midi in [('eb1',27),('a1',33),('eb2',39),('a2',45),('eb3',51),('a3',57)]:
    ENTRIES.append(('bass','pizz',midi,'Samples/pizz/'+label+'_vl3_rr1.wav',None))

def get(url):
    with urllib.request.urlopen(url, timeout=25) as response:
        return response.read()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def original_url(group,path):
    repo,rev,_=SOURCES[group]
    return "https://raw.githubusercontent.com/"+repo+"/"+rev+"/"+urllib.parse.quote(path)

def produce(entry):
    import numpy as np
    family,kind,pitch,path,string=entry
    src=get(original_url(family,path))
    data=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i','pipe:0','-vn','-ac','1','-ar',str(RATE),
                        '-t','2.2','-f','f32le','pipe:1'],input=src,check=True,capture_output=True).stdout
    signal=np.frombuffer(data,dtype='<f4').copy()
    threshold=max(0.0001,float(np.max(abs(signal)))*.025)
    initial=int(np.argmax(abs(signal)>threshold))
    signal=signal[max(0,initial-int(.006*RATE)):]
    assert len(signal)>RATE*.3, path
    entry={"family":family,"articulation":kind,"pitch":pitch,"sourcePath":path,"sourceSha256":sha(src)}
    if string is not None: entry["stringMidi"]=string
    if kind=='arco':
        fade=int(.048*RATE)
        # Join two similar sustained sections, then blend into the exact signal
        # immediately preceding the chosen loop start. The real attack is untouched.
        a_range=range(int(.25*RATE),min(int(.49*RATE),len(signal)-int(.24*RATE)),83)
        b_range=range(int(.62*RATE),min(int(1.14*RATE),len(signal)),71)
        def cost(a,b):
            x,y=signal[a-fade:a],signal[b-fade:b]
            xdot,ydot=np.dot(x,x),np.dot(y,y)
            corr=np.dot(x,y)/(max(1e-12,float(xdot*ydot))**.5)
            energy_gap=abs(float(xdot-ydot))/max(.00001,float(xdot+ydot))
            # Prefer some sustained texture, not a matching single cycle.
            return corr-energy_gap*.20+min((b-a)/RATE,.7)*.13
        a,b=max(((a,b) for a in a_range for b in b_range if b-a>RATE*.30),key=lambda pair:cost(*pair))
        f=np.sin(np.linspace(0,np.pi/2,fade,dtype=np.float32))**2
        signal[b-fade:b]=signal[b-fade:b]*(1-f)+signal[a-fade:a]*f
        signal=signal[:b]
        level=signal[a:b]
        entry.update(loopStart=a,loopEnd=b)
    else:
        signal=signal[:int(.88*RATE)]
        fade=min(int(.055*RATE),len(signal)//8)
        signal[-fade:]*=np.linspace(1,0,fade,dtype=np.float32)
        level=signal[:int(.23*RATE)]
    rms=float(np.sqrt(np.mean(level**2)))
    gain=min(.12/max(.0001,rms),.86/max(.0001,float(np.max(abs(signal)))))
    pcm=np.round(signal*gain*32767).astype('<i2')
    out=io.BytesIO()
    with wave.open(out,'wb') as writer:
        writer.setnchannels(1);writer.setsampwidth(2);writer.setframerate(RATE);writer.writeframes(pcm.tobytes())
    content=out.getvalue()
    name=f'{family}-{kind}-{pitch}-{sha(content)[:8]}.wav'
    entry.update(file=name,sha256=sha(content),bytes=len(content),frames=len(signal))
    return entry,content

def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    sources={}
    for group,(repo,rev,credit) in SOURCES.items():
        license_text=get(original_url(group,'LICENSE'))
        assert b'CC0 1.0 Universal' in license_text
        sources[group]={"repository":repo,"revision":rev,"credit":credit,"license":"CC0-1.0","licenseSha256":sha(license_text)}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        assets=list(pool.map(produce,ENTRIES))
    for entry,content in assets:
        (ROOT/entry['file']).write_bytes(content)
        print(entry['file'],entry['bytes'],flush=True)
    manifest={"version":1,"sampleRate":RATE,"sources":sources,"samples":[entry for entry,_ in assets]}
    (ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(sum(entry['bytes'] for entry,_ in assets),'bytes')

if __name__=='__main__': main()
