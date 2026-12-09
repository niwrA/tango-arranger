<script setup lang="ts">
import {ref} from 'vue';
import {cloudAccount as account} from './cloudAccount';
const {configured,busy,pending,expiresAt,message,library}=account;
const email=ref('');
async function requestLink(){
 const address=email.value;
 email.value='';
 await account.requestLink(address);
}
</script>

<template>
 <section v-if="configured" class="editor cloud-account-panel" aria-labelledby="cloud-account-title">
  <h2 id="cloud-account-title">Personal cloud library</h2>
  <p>Optional. Your songs stay on this device unless you explicitly share them with the cloud.</p>
  <div v-if="pending" class="cloud-account-actions">
   <p>Confirm this sign-in link to open your private cloud library.</p>
   <button type="button" class="primary" :disabled="busy" @click="account.confirmLink()">Confirm sign-in</button>
   <button type="button" class="secondary" :disabled="busy" @click="account.dismissLink()">Cancel</button>
  </div>
  <template v-else-if="expiresAt">
   <p>Signed in for this tab. Reloading or closing it clears your local session.</p>
   <div class="cloud-account-actions">
    <button type="button" class="secondary" :disabled="busy" @click="account.refreshLibrary()">Refresh cloud library</button>
    <button type="button" class="secondary" :disabled="busy" @click="account.signOut()">Sign out</button>
   </div>
   <template v-if="library!==null">
    <p v-if="!library.length">Your cloud library is empty.</p>
    <ul v-else><li v-for="song in library" :key="song.id">{{song.title}} · revision {{song.revision}}</li></ul>
   </template>
  </template>
  <form v-else class="cloud-account-actions" @submit.prevent="requestLink">
   <label>Email <input v-model="email" type="email" autocomplete="email" required maxlength="254" :disabled="busy"/></label>
   <button type="submit" class="secondary" :disabled="busy">Request sign-in link</button>
  </form>
  <p v-if="busy" role="status">Contacting the cloud service…</p>
  <p v-if="message" role="status">{{message}}</p>
 </section>
</template>

<style scoped>
.cloud-account-panel{margin-block:1rem}
.cloud-account-actions{display:flex;align-items:end;gap:.6rem;flex-wrap:wrap}
.cloud-account-actions p{flex-basis:100%}
.cloud-account-actions label{display:grid;gap:.25rem;flex:1;min-width:12rem}
.cloud-account-actions input{width:100%;min-width:0}
</style>
