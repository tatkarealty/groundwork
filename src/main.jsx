import { App } from './shell.jsx';
import { isNativeApp } from './lib.js';
if (isNativeApp()) document.documentElement.classList.add('native-app');
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
