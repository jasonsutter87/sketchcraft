// Plugins on Android (round three): the phone app hides the plugin screens, the menu, the library and Install from file.
// The plugin engine stays (the plugins folder, loading, the built-ins), so turning this back on is one constant.
// Desktop and the browser build always show them. (No import of the engine: the menu model stays pure.) The built-ins (Cut list, Map region) stay reachable under Tools.
/** Hide the plugin screens on Android. Set false to show them there again. */
export const HIDE_PLUGINS_ON_ANDROID = true;

/** Is this the Android app? */
export const onAndroid = (tauri: boolean = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window, agent: string = typeof navigator === "undefined" ? "" : navigator.userAgent) => tauri && /Android/i.test(agent);

/** Do the plugin screens show here? */
export const pluginsUi = (hide: boolean = HIDE_PLUGINS_ON_ANDROID, android: boolean = onAndroid()) => !(hide && android);

/** The one answer for this run of the app. */
export const PLUGINS_UI = pluginsUi();
