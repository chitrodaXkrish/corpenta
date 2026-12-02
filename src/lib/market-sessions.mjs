/** @param {{open:number;close:number}} session @param {number} hourUtc */
export function isSessionOpen(session,hourUtc){
  const {open,close}=session;
  return open<close?hourUtc>=open&&hourUtc<close:hourUtc>=open||hourUtc<close;
}
