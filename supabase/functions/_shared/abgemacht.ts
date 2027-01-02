/**
 * Mitteilung an die Eltern, wenn das Kind eine Abmachung als erledigt meldet (send-push, screen_time_request_new).
 * Die Regeln dazu stehen in der Datenbank: abmachung_erledigt(), Test scripts/test-abgemacht.sh.
 */
export function erledigtText(kindName: string, aufgabe: string, minuten: number): { title: string; message: string } {
  return {
    title: `✅ Erledigt: ${aufgabe}`,
    message: `${kindName} hat „${aufgabe}“ als erledigt gemeldet und möchte dafür ${minuten} ${minuten === 1 ? 'Minute' : 'Minuten'} Bildschirmzeit.`,
  };
}
