const SB_URL = 'https://kiqlflneptoyeiwzmjsr.supabase.co';
const SB_KEY = 'sb_publishable_n2wJ-gAepvkJMfyf92HooQ__n4_FW9m';

const REMEMBER_KEY = 'cm_session_only';
const authStorage = {
  getItem(key) {
    return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
  },
  setItem(key, value) {
    if (window.sessionStorage.getItem(REMEMBER_KEY) === '1') {
      window.localStorage.removeItem(key);
      window.sessionStorage.setItem(key, value);
    } else {
      window.sessionStorage.removeItem(key);
      window.localStorage.setItem(key, value);
    }
  },
  removeItem(key) {
    window.sessionStorage.removeItem(key);
    window.localStorage.removeItem(key);
  }
};

const sb = window.supabase.createClient(SB_URL, SB_KEY, {
  auth: { storage: authStorage }
});
