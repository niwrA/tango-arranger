import {readonly,shallowRef} from 'vue';
import {CHART_KEYBOARD_VIEW,normalizeBandoneonKeyboardView,type BandoneonKeyboardView} from './bandoneonKeyboardGeometry';

const key='tango-bandoneon-keyboard-view';
function load():BandoneonKeyboardView{
 try{return normalizeBandoneonKeyboardView(JSON.parse(localStorage.getItem(key)??'null'));}
 catch{return CHART_KEYBOARD_VIEW;}
}
const view=shallowRef(load());
export function useBandoneonKeyboardView(){return readonly(view);}
export function setBandoneonKeyboardView(value:BandoneonKeyboardView){
 view.value=normalizeBandoneonKeyboardView(value);
 try{localStorage.setItem(key,JSON.stringify(view.value));}catch{/* Keep a working preference for this session. */}
}
