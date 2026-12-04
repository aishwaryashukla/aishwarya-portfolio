/**
 * Lets the site owner keep their own visits out of Google Analytics on any network.
 *
 * Open any page with `?exclude-me` once in each browser (phone included) and that
 * browser's hits are tagged `traffic_type=internal`, which GA's "Internal Traffic"
 * data filter drops. `?include-me` undoes it. The choice is kept in localStorage.
 */
export const EXCLUDE_PARAM = "exclude-me";
export const INCLUDE_PARAM = "include-me";
export const NOTICE_KEY = "analytics-notice";
const STORAGE_KEY = "analytics-excluded";

export type ExclusionNotice = "excluded" | "included";

/**
 * Runs in <head> before the GA snippet, so the `set` command lands in the dataLayer
 * ahead of `config` and the very first page_view is already tagged. It also removes
 * the parameter from the address bar and leaves a one-off notice for the toast.
 */
export const exclusionScript = `(function(){try{var u=new URL(location.href),p=u.searchParams,n=null;if(p.has("${EXCLUDE_PARAM}")){localStorage.setItem("${STORAGE_KEY}","1");n="excluded"}else if(p.has("${INCLUDE_PARAM}")){localStorage.removeItem("${STORAGE_KEY}");n="included"}if(n){sessionStorage.setItem("${NOTICE_KEY}",n);p.delete("${EXCLUDE_PARAM}");p.delete("${INCLUDE_PARAM}");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}if(localStorage.getItem("${STORAGE_KEY}")==="1"){var d=window.dataLayer=window.dataLayer||[];(function(){d.push(arguments)})("set",{traffic_type:"internal"})}}catch(e){}})();`;
