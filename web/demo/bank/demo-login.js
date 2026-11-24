// Demo på liguwa.com: loggar in direkt som en påhittad handläggare på en påhittad bank,
// så att man kommer rakt till inkorgen. Logga ut för att välja en annan handläggare.
try {
  if (!sessionStorage.getItem('liguwa.bank.session') && !sessionStorage.getItem('liguwa.demo.loggedOut')) {
    sessionStorage.setItem('liguwa.bank.session', "{\"token\": \"demo-8b5c27ec-fdfd-434b-a4fe-e04a423af3e3\", \"expiresAt\": \"2099-12-31T00:00:00.000Z\", \"me\": {\"role\": \"bank_user\", \"userId\": \"8b5c27ec-fdfd-434b-a4fe-e04a423af3e3\", \"name\": \"Karin Malmgren\", \"bankRole\": \"teamledare\", \"bank\": {\"id\": \"stenasa-sparbank\", \"name\": \"Stenåsa Sparbank\", \"shortName\": \"Stenåsa Sparbank\", \"color\": \"#2F6B8F\", \"initials\": \"ST\", \"isFictional\": true}}}");
  }
} catch (e) { /* privat läge */ }
