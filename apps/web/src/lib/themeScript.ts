// Shared by the server layout (inline script) and the client theme hook, so no "use client" here.

export const THEME_KEY = "docchat.theme";

/**
 * Runs in <head> before the page paints, so a dark-mode visitor never sees a white flash.
 * Kept as a string because it must not wait for React to load.
 */
export const themeInitScript = `(function(){document.documentElement.classList.add("js");try{var k=${JSON.stringify(THEME_KEY)};var m=window.matchMedia("(prefers-color-scheme: dark)");function a(){var p=localStorage.getItem(k)||"system";var d=p==="dark"||(p!=="light"&&m.matches);document.documentElement.classList.toggle("dark",d);}a();m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a();});}catch(e){}})();`;
