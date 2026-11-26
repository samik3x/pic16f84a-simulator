/**
 * Presets and Code Examples for PIC16F84A Simulator
 */

const TEMPLATE_C = `// CONFIG
#pragma config FOSC = EXTRC     // Oscillator Selection bits (RC oscillator)
#pragma config WDTE = OFF       // Watchdog Timer (WDT disabled)
#pragma config PWRTE = ON       // Power-up Timer Enable bit (Power-up Timer is enabled)
#pragma config CP = OFF         // Code Protection bit (Code protection disabled)

#include <xc.h>


void main(void) {
    

    
    return;
}
`;

const COMMANDY_C = `// CONFIG
#pragma config FOSC = EXTRC
#pragma config WDTE = OFF
#pragma config PWRTE = ON
#pragma config CP = OFF

#include <xc.h>

#define TL1 PORTAbits.RA0
#define TL2 PORTAbits.RA1
#define TL3 PORTAbits.RA2
#define TL4 PORTAbits.RA3
#define TL5 PORTAbits.RA4

#define _XTAL_FREQ 4000000

void main(void) {
    // Nastavenie smeru pinov (TRIS): 1 = Vstup (Input), 0 = Výstup (Output)
    TRISA = 0x1f; // Všetkých 5 pinov PORTA ako vstupy pre tlačidlá TL1-TL5
    TRISB = 0x00; // Všetkých 8 pinov PORTB ako výstupy pre LED 1-8

    PORTB = 0x00; // Počiatočné zhasnutie všetkých LED diód

    while (1) {
        // Tlačidlá sú vypnuté (0), pri stlačení majú hodnotu 1
        if (TL1 == 1) {
            PORTB = 0x01; // Rozsvieť LED 1 (RB0)
        } else if (TL2 == 1) {
            PORTB = 0x02; // Rozsvieť LED 2 (RB1)
        } else if (TL3 == 1) {
            PORTB = 0x04; // Rozsvieť LED 3 (RB2)
        } else if (TL4 == 1) {
            PORTB = 0x08; // Rozsvieť LED 4 (RB3)
        } else if (TL5 == 1) {
            PORTB = 0xFF; // Rozsvieť všetky LED 1-8
        } else {
            PORTB = 0x00; // Žiadne tlačidlo nestlačené -> zhasni LED
        }
    }

    return;
}
`;

const EXAMPLES = [
    {
        id: 'kocka',
        title: 'Kocka s tlačidlom TL1 (Náhoda)',
        code: `// CONFIG
#pragma config FOSC = EXTRC
#pragma config WDTE = OFF
#pragma config PWRTE = ON
#pragma config CP = OFF

#define _XTAL_FREQ 4000000
#include <xc.h>

#define TL1 PORTAbits.RA0

int i;
int nahoda = 0;
char kocka[8] = {0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80};
 
void main(void) {
    
    TRISA = 0x01;
    TRISB = 0x00;
    PORTB = 0x00;

    while (1) {
        if (TL1) {
            while (TL1) {
                PORTB = 0xff;
                __delay_ms(200);
                nahoda = (nahoda + 1) % 8;
            }
            for(i = 0; i < 3; i++){
                PORTB = kocka[nahoda];
                __delay_ms(50);
                PORTB = 0x00;
                __delay_ms(50);
            }
            PORTB = kocka[nahoda];
        }
    }
    
    return;
}
`,
        desc: 'Keď držíme TL1 svietia všetky LEDky a prebieha miešanie. Po uvoľnení TL1 jedna z LEDiek 3-krát zabliká a zostane svietiť.'
    },
    {
        id: 'template',
        title: 'Predvolená šablóna (template.c)',
        code: TEMPLATE_C,
        desc: 'Čistá štartovacia šablóna zo súboru template.c s konfiguráciou a funkciou main().'
    },
    {
        id: 'commandy',
        title: 'Príkazy a tlačidlá (commandy.c)',
        code: COMMANDY_C,
        desc: 'Ukážka so všetkými príkazmi z commandy.c (TL1-TL5 definície, TRISA, TRISB, PORTB).'
    },
    {
        id: 'svetelny_had',
        title: 'Svetelný had',
        code: `// CONFIG
#pragma config FOSC = EXTRC
#pragma config WDTE = OFF
#pragma config PWRTE = ON
#pragma config CP = OFF

#define _XTAL_FREQ 4000000
#include <xc.h>

#define TL1 PORTAbits.RA0

int i;
int nahoda = 0;
char had[8] = {0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80};

void main(void) {
    TRISA = 0x01;
    TRISB = 0x00;
    PORTB = 0x00;

    while (1) {
        if (TL1) {
            while (TL1) {
                PORTB = had[nahoda];
                __delay_ms(50);
                nahoda = (nahoda + 1) % 8;
            }
            for (i = 0; i < 3; i++) {
                PORTB = had[nahoda];
                __delay_ms(50);
                PORTB = 0x00;
                __delay_ms(50);
            }
            PORTB = had[nahoda];
        }
    }
    return;
}
`,
        desc: 'Pri držaní TL1 svetlo rotuje cez diódy LED 1 až LED 8. Po uvoľnení TL1 vybraná LEDka 3-krát zabliká a zostane svietiť.'
    },
    {
        id: 'kocka_hb_db',
        title: 'Program kocka horný bit a dolný bit',
        code: `// CONFIG
#pragma config FOSC = EXTRC     // Oscillator Selection bits (RC oscillator)
#pragma config WDTE = OFF       // Watchdog Timer (WDT disabled)
#pragma config PWRTE = ON       // Power-up Timer Enable bit (Power-up Timer is enabled)
#pragma config CP = OFF         // Code Protection bit (Code protection disabled)

#define _XTAL_FREQ 4000000
#include <xc.h>

#define TL1 PORTAbits.RA0
#define TL2 PORTAbits.RA1

int i;
int nahoda = 0;
int nahoda2 = 0;
char kockaDB[6] = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06};
char kockaHB[6] = {0x10, 0x20, 0x30, 0x40, 0x50, 0x60};
char vysledokDB = 0;
char vysledokHB = 0;

void main(void) {
    TRISA = 0x03;
    TRISB = 0x00;
    PORTB = 0x00;

    while (1) {
        if (TL1) {
            while (TL1) {
                PORTB = vysledokHB | 0x0f;
                nahoda = (nahoda + 1) % 6;
                __delay_ms(20);
            }
            for (i = 0; i < 3; i++) {
                PORTB = vysledokHB | kockaDB[nahoda];
                __delay_ms(200);
                PORTB = vysledokHB;
                __delay_ms(200);
            }
            vysledokDB = kockaDB[nahoda];
            PORTB = vysledokDB | vysledokHB;
        }

        if (TL2) {
            while (TL2) {
                PORTB = 0xf0 | vysledokDB;
                nahoda2 = (nahoda2 + 1) % 6;
                __delay_ms(20);
            }
            for (i = 0; i < 3; i++) {
                PORTB = kockaHB[nahoda2] | vysledokDB;
                __delay_ms(200);
                PORTB = vysledokDB;
                __delay_ms(200);
            }
            vysledokHB = kockaHB[nahoda2];
            PORTB = vysledokHB | vysledokDB;
        }
    }
    return;
}
`,
        desc: 'Dvojitá kocka: TL1 mieša dolné bity (LED 1–4, hodnoty 1–6), TL2 mieša horné bity (LED 5–8, hodnoty 1–6). Výsledné polovičky sa spájajú pomocou bitového OR a svietia spolu na PORTB.'
    },
    {
        id: 'reset',
        title: 'Program na vyresetovanie',
        code: `// CONFIG
#pragma config FOSC = EXTRC     // Oscillator Selection bits (RC oscillator)
#pragma config WDTE = OFF       // Watchdog Timer (WDT disabled)
#pragma config PWRTE = ON       // Power-up Timer Enable bit (Power-up Timer is enabled)
#pragma config CP = OFF         // Code Protection bit (Code protection disabled)

#define _XTAL_FREQ 4000000
#include <xc.h>

#define TL1 PORTAbits.RA0

void main(void) {
    TRISA = 0x01;
    TRISB = 0x00;
    PORTB = 0x00;

    while (1) {
        if (TL1) {
            PORTB = 0x00;
        }
    }
    return;
}
`,
        desc: 'Po stlačení tlačidla TL1 sa vynuluje výstup PORTB a zhasnú sa všetky svietiace LED diódy.'
    }
];

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TEMPLATE_C, COMMANDY_C, EXAMPLES };
}
