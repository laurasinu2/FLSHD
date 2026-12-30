// Each token has a contextual gloss. No requests to external translation services.
const lines = `Eine Tasse Kaffee, bitte!|¡Una taza de café, por favor!|una/taza/café/por favor
Guten Appetit!|¡Buen provecho!|buen/apetito
Ich habe noch eine Bitte.|Tengo una petición más.|yo/tengo/aún/una/petición
Vielen Dank!|¡Muchas gracias!|muchas/gracias
Nein, danke!|¡No, gracias!|no/gracias
Herzlich willkommen!|¡Te damos la bienvenida!|cordialmente/bienvenido
Auf Wiedersehen!|¡Hasta la vista!|hasta/volver a vernos
Hallo, wie geht es dir?|Hola, ¿cómo estás?|hola/cómo/va/ello/a ti
Vorsicht, ein Auto!|¡Cuidado, un coche!|cuidado/un/coche
Herzlichen Glückwunsch zum Geburtstag!|¡Feliz cumpleaños!|cordial/felicitación/por el/cumpleaños
Hier ist mein Ausweis.|Aquí está mi documento de identidad.|aquí/está/mi/documento de identidad
Wie ist deine Adresse?|¿Cuál es tu dirección?|cómo/es/tu/dirección
Ich komme aus Deutschland.|Soy de Alemania.|yo/vengo/de/Alemania
Wo ist der Bahnhof?|¿Dónde está la estación de tren?|dónde/está/la/estación de tren
Ich nehme den Bus.|Voy en autobús.|yo/tomo/el/autobús
Das ist meine Schwester.|Esta es mi hermana.|esta/es/mi/hermana
Mein Bruder ist hier.|Mi hermano está aquí.|mi/hermano/está/aquí
Wir wohnen in Berlin.|Vivimos en Berlín.|nosotros/vivimos/en/Berlín
Das Haus ist klein.|La casa es pequeña.|la/casa/es/pequeña
Die Küche ist hell.|La cocina es luminosa.|la/cocina/es/luminosa
Wo ist mein Schlüssel?|¿Dónde está mi llave?|dónde/está/mi/llave
Das Zimmer ist frei.|La habitación está libre.|la/habitación/está/libre
Ich möchte ein Glas Wasser.|Quisiera un vaso de agua.|yo/quisiera/un/vaso/agua
Das Brot ist frisch.|El pan está fresco.|el/pan/está/fresco
Der Apfel ist rot.|La manzana es roja.|la/manzana/es/roja
Der Zug kommt heute.|El tren llega hoy.|el/tren/llega/hoy
Die Schule ist dort.|La escuela está allí.|la/escuela/está/allí
Wie viel kostet das?|¿Cuánto cuesta eso?|cómo/mucho/cuesta/eso
Ich bin müde.|Estoy cansado.|yo/estoy/cansado
Wir gehen nach Hause.|Vamos a casa.|nosotros/vamos/a/casa
Das ist sehr teuer.|Eso es muy caro.|eso/es/muy/caro
Ich bin morgen hier.|Mañana estaré aquí.|yo/estoy/mañana/aquí
Die Sonne scheint.|Hace sol.|el/sol/brilla
Wir haben keine Zeit.|No tenemos tiempo.|nosotros/tenemos/ningún/tiempo
Der Hund ist draußen.|El perro está fuera.|el/perro/está/fuera
Kann ich bar bezahlen?|¿Puedo pagar en efectivo?|puedo/yo/en efectivo/pagar
Meine Mutter ist krank.|Mi madre está enferma.|mi/madre/está/enferma
Ich brauche Hilfe.|Necesito ayuda.|yo/necesito/ayuda
Die Post ist links.|Correos está a la izquierda.|la/oficina de correos/está/a la izquierda
Hier ist die Rechnung.|Aquí está la cuenta.|aquí/está/la/cuenta
Das Handy ist kaputt.|El móvil está roto.|el/móvil/está/roto
Wir sind im Garten.|Estamos en el jardín.|nosotros/estamos/en el/jardín
Ich mag Musik.|Me gusta la música.|yo/me gusta/música
Das ist mein Buch.|Este es mi libro.|este/es/mi/libro
Wo ist die Toilette?|¿Dónde está el baño?|dónde/está/el/baño
Es ist schon spät.|Ya es tarde.|ello/es/ya/tarde
Ich habe Hunger.|Tengo hambre.|yo/tengo/hambre
Wir fahren ans Meer.|Vamos al mar.|nosotros/vamos/al/mar
Die Tür ist geschlossen.|La puerta está cerrada.|la/puerta/está/cerrada
Die Prüfung beginnt jetzt.|El examen empieza ahora.|el/examen/empieza/ahora`;
const examples=lines.split("\n").map(line=>{
 const [de,es,list]=line.split("|");
 return {de,es,gloss:list.split("/")};
});
const verbs="lernen:estudiar lesen:leer schreiben:escribir spielen:jugar reisen:viajar schlafen:dormir arbeiten:trabajar kochen:cocinar tanzen:bailar schwimmen:nadar essen:comer trinken:beber wandern:caminar einkaufen:comprar telefonieren:telefonear frühstücken:desayunar fliegen:volar feiern:celebrar lachen:reír warten:esperar helfen:ayudar üben:practicar".split(" ");
for(const pair of verbs){
 const [v,s]=pair.split(":");
 examples.push({de:"Wir möchten heute "+v+".",es:"Hoy queremos "+s+".",gloss:["nosotros","queremos","hoy",s]});
}
const byTarget=new Map();
for(const e of examples){
 const tokens=e.de.match(/\p{L}+/gu);
 if(tokens.length!==e.gloss.length)continue;
 tokens.forEach((token,index)=>{
   const key=index===0 && !["Hallo","Vielen","Herzlich","Guten"].includes(token)?token.toLowerCase():token;
   if(!byTarget.has(key))byTarget.set(key,{...e,index});
 });
}
export function phraseFor(word){
 return byTarget.get(word.german)||null;
}
