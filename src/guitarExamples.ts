import {blankProject,setProjectRoster,type Instrument,type KeySignature,type Project,type Role} from './music';

const STUDIES=[
 {id:'__example_guitar_tango__',title:'Farol de papel',description:'Original guitar study · solo tango · 4/4',
  beats:4,bpm:104,key:'Am',profile:'traditional',instruments:['Guitar'],roles:{Guitar:'melody'},
  chords:['Am','Dm','E7','Am','C','Dm','E7','Am'],
  melody:[[64,67,69],[65,64,62],[59,62,64],[60,59,57],[64,67,72],[69,65,62],[64,62,59],[57]]},
 {id:'__example_guitar_milonga__',title:'Dos pasos',description:'Original guitar study · milonga duo · 2/4',
  beats:2,bpm:108,key:'Dm',profile:'milonga',instruments:['Bandoneon I','Guitar'],roles:{'Bandoneon I':'melody',Guitar:'chords'},
  chords:['Dm','Dm','Gm','A7','Dm','Bb','A7','Dm'],
  melody:[[62,65,69],[65,64,62],[67,70,67],[64,67,69],[65,69,74],[70,69,65],[64,67,64],[62]]},
 {id:'__example_guitar_vals__',title:'Vuelta al río',description:'Original guitar study · vals trio · 3/4',
  beats:3,bpm:146,key:'G',profile:'traditional',instruments:['Guitar I','Guitar II','Guitar III'],roles:{'Guitar I':'melody','Guitar II':'chords','Guitar III':'bass'},
  chords:['G','D7','Em','B7','C','Am','D7','G'],
  melody:[[67,71,74],[72,69,66],[67,64,71],[69,66,63],[64,67,72],[69,72,76],[74,72,69],[67]]},
] as const;
export const guitarExamples=STUDIES.map(({id,title,description})=>({id,title,description}));
export function guitarExampleProject(id:string):Project|undefined{
 const study=STUDIES.find(s=>s.id===id);
 if(!study)return;
 const project=setProjectRoster(blankProject({title:study.title,measures:study.chords.length,sections:1,beats:study.beats,bpm:study.bpm}),study.instruments);
 const section=project.bars[0].section;
 project.profile=study.profile;
 project.sectionKeys={[section]:study.key as KeySignature};
 project.roles={[section]:{...study.roles} as Partial<Record<Instrument,Role>>};
 project.bars.forEach((bar,index)=>{
  bar.chord=study.chords[index];
  const line=study.melody[index];
  const step=study.beats===2?.5:1;
  bar.melody=line.map((pitch,i)=>({pitch,start:i*step,duration:i===line.length-1?study.beats-i*step:step,velocity:86}));
 });
 return project;
}
