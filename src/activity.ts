/** Last time the person touched, clicked or typed anywhere (drives auto-lock). Modals and sheets
 *  sit outside the root view, so they report here too. */
let last = Date.now();
export const touch = () => { last = Date.now(); };
export const lastActivity = () => last;
