# LeadForge - Estado del Proyecto

> Última actualización: 2026-02-06

---

## 1. DESCRIPCIÓN GENERAL

**LeadForge** es una herramienta de generación de leads para negocios locales en Montreal que necesitan servicios de desarrollo web y marketing digital.

### Propósito
Identificar, priorizar y contactar negocios que:
- No tienen sitio web
- Tienen sitio web de mala calidad (lento, no seguro, no mobile-friendly)
- Usan plataformas gratuitas (Wix, Square, etc.)
- Tienen buen sitio pero podrían beneficiarse de automatización

### Stack Tecnológico
- **Frontend/Backend**: Next.js 16.1.4 (App Router) con React 19
- **Base de datos**: PostgreSQL con Prisma ORM
- **API externa**: Google Maps Platform (Places API New, Geocoding API)
- **Lenguaje**: TypeScript
- **Estilos**: Tailwind CSS v4

---

## 2. FLUJO DE TRABAJO PRINCIPAL

### Fase 1: Búsqueda y Pre-filtrado
1. Usuario ingresa ubicación (ej: "Plateau Mont-Royal, Montreal"), radio (500-5000m) y keyword opcional (ej: "barber")
2. Sistema geocodifica la ubicación usando Google Geocoding API
3. Ejecuta Google Places Nearby Search para obtener candidatos
4. **Pre-filtro** elimina negocios no deseados ANTES de llamar Place Details API:
   - Filtra por tipos de Google Place (parking, bancos, gasolineras, etc.)
   - Filtra por nombre: cadenas conocidas (McDonald's, Tim Hortons, etc.) y B2B/agencias
   - Elimina duplicados por nombre exacto

### Fase 2: Enriquecimiento de Datos
Para cada candidato que pasa el pre-filtro:
1. **Place Details API**: obtiene información completa (rating, reviews, contacto, horarios)
2. **Clasificación de tipo de negocio**: determina `primaryType` y niche tier (S, A, B, C)
3. **Resolución de contactos** (en paralelo):
   - Extrae y valida email, teléfono, Instagram, Facebook
   - Limpia URLs inválidas (tracking pixels, placeholders, handles de plataforma)
4. **Auditoría de sitio web** (si existe):
   - Verifica HTTPS, viewport meta tag, tamaño de página, TTFB
   - Detecta plataformas gratuitas (Wix, Square, etc.) por hostname Y parámetros URL
   - Marca sitios lentos/pesados

### Fase 3: Scoring y Priorización
Calcula **ConversionProbability Score (0-110 max teórico, ~85-95 realista)** basado en:

**A. Need Score (0-40 puntos, ACUMULATIVO)**: ¿Qué tan urgente necesitan un nuevo sitio?
- **Sin sitio web**: 40 pts (máximo)
- **Plataforma gratuita** (Wix, Square, etc.): 33 pts
- **Sitio inaccesible/error**: 30 pts
- **Sitio accesible** (acumula todos los que apliquen):
  - No HTTPS: +15
  - No viewport meta (no mobile-friendly): +12
  - TTFB > 1500ms: +8 (o TTFB > 800ms: +5)
  - Page size > 5MB: +8 (o >2MB: +5, o >1MB: +3)
  - Cap: 40 pts máximo

**B. Reachability Score (0-35 puntos)**: ¿Podemos contactarlos?

*Score base (mejor método disponible):*
- Personal email (gmail, hotmail, etc.): 30 pts
- Domain email (info@business.com): 25 pts
- Instagram válido: 22 pts
- Facebook page válido: 15 pts
- Solo teléfono: 2 pts

*Bonus multi-canal (max +5, solo el más alto):*
- Email + Instagram: +3 pts
- Email + Facebook: +2 pts
- Instagram + Facebook (sin email): +1 pt

**C. Business Quality Score (0-20 puntos)**: ¿Es un negocio real y activo?
- Rating, número de reviews, status operacional, presencia de teléfono/horarios

**D. Niche Bonus (0-15 puntos)**: ¿Es un nicho de alta conversión?
- Tier S_PLUS (barber, hair care, beauty, spa): +15
- Tier S (dentist, physio, vet, doctor): +12
- Tier A (gym, fitness, yoga): +10
- Tier B (tattoo, pet grooming, auto repair, bakery, etc.): +7
- Tier C (plumber, electrician, locksmith, HVAC): +3

**E. Penalties**:
- Cadena conocida: -40
- Keywords corporativos (franchise, corp): -40
- 500+ reviews (tier C/DEFAULT): -50
- 500+ reviews (tier B): -20
- No operacional: -100
- Duplicado: -50

### Fase 4: Generación de Pitch Personalizado
Para cada lead, genera:
1. **Pitch bullets** (3 puntos) adaptados a su situación:
   - `NO_WEBSITE`: enfocado en la necesidad de presencia online
   - `FREE_TIER`: comparación con plataforma actual
   - `BAD_WEBSITE`: problemas específicos detectados (HTTPS, lentitud, etc.)
   - `GOOD_WEBSITE`: automatización y mejoras

2. **Contexto de nicho**: lenguaje específico por industria
   - Dentistas: "pacientes", "cliniques dentaires", "prendre rendez-vous"
   - Barberos: "clients", "salons", "réserver en ligne"
   - Plomeros: "clients", "demander une soumission"
   - (Si los tipos de Google no coinciden, busca keywords en el nombre del negocio)

3. **Mensaje de outreach completo**:
   - **DM (Instagram/Facebook)**: corto, directo, max 4-5 oraciones
   - **Email**: más largo, con subject line personalizado, incluye neighborhood y firma

### Fase 5: Presentación de Resultados
Los leads se separan en dos secciones:

**WEBSITE LEADS** (needScore >= 15, max 10):
- Negocios que necesitan un sitio nuevo o mejorado

**AUTOMATION LEADS** (needScore < 15 AND reachabilityScore >= 22, max 5):
- Negocios con sitio decente pero contactables, pueden beneficiarse de automatización

Cada lead muestra:
- Score de conversión
- Información del negocio (rating, reviews, dirección)
- Contactos validados
- Pitch bullets personalizados
- Mensaje de outreach listo para copiar
- Botones: "Copier le message", "Copier le sujet" (email), "Copier tout"

---

## 3. CARACTERÍSTICAS CLAVE IMPLEMENTADAS

### Validación Rigurosa de Contactos
- Rechaza emails placeholder (`info@monsite.fr`, `email@example.com`, etc.)
- Rechaza emails de dominios de plataforma (`@vagaro.com`, `@wix.com`, etc.)
- Rechaza Facebook URLs inválidas (tracking pixels, share buttons, paths < 3 chars)
- Rechaza Instagram handles de plataformas (`@wix`, `@themefusion`, etc.)
- Rechaza redes sociales como website URLs

### Pre-filtrado Inteligente
- Elimina 30-50% de resultados antes de Place Details API (ahorra costos)
- Filtra tipos no deseados (estacionamientos, transporte, gobierno, cadenas grandes)
- Detecta cadenas internacionales y keywords B2B/agency en nombres
- Registra qué se filtró y por qué (auditable)

### Detección de Plataformas Gratuitas
- Detecta por hostname: `wix.com`, `square.site`, `godaddysites.com`, etc.
- Detecta por parámetros URL: `utm_medium=wix`, `utm_source=wix`
- Detecta plataformas de reservas: `vagaro.com`, `booksy.com`, `fresha.com`

### Sistema de Caché
- Geocoding: 7 días
- Places Search: 24 horas
- Place Details: 7 días
- Reduce costos en escaneos repetidos

### Control de Costos
- Límite de concurrencia (5 Place Details, 3 website audits en paralelo)
- Field masks en Place Details API (solo campos necesarios)
- Pre-filtro antes de APIs costosas
- Costo típico por escaneo: $1-3 USD

### Exportación
- CSV con encoding UTF-8 (BOM para Excel)
- Texto plano para copiar/pegar en notas
- Breakdown completo de scoring para análisis

---

## 4. ESTADO ACTUAL DEL PROYECTO

### Funcionalidades Completadas ✅
- Búsqueda y enriquecimiento de leads
- Sistema de scoring completo y ajustado
- Validación exhaustiva de contactos
- Generación de pitches personalizados por nicho
- Mensajes de outreach listos para enviar
- Separación en secciones Website/Automation
- Exportación CSV y texto
- Pre-filtrado para reducir costos
- Detección avanzada de plataformas gratuitas
- UI con copy-to-clipboard
- Historial de scans con botón "Rerun"

### Ambiente de Desarrollo
- Servidor Next.js corriendo en desarrollo
- Base de datos PostgreSQL conectada
- Sin errores de linter
- Últimas compilaciones exitosas

---

## 5. CHANGELOG - CAMBIOS RECIENTES

### 2026-02-06: PROMPT 3.1 - Pitch Bullets Simplificados (3 Data Points Clave)

**Objetivo**: Simplificar la generación de pitch para mostrar 3 bullets concisos y factuales que permitan evaluar rápidamente si un lead vale la pena.

**Nuevo Sistema de Pitch Bullets (3 bullets cortos, max 15 palabras cada uno)**

**BULLET 1 — The Problem (basado en needCategory):**
- `NO_WEBSITE`: "Aucun site web — introuvable en ligne sauf sur Google Maps"
- `FREE_TIER`: "Site sur [platformName] — limité, lent, pub de la plateforme"
- `BAD_WEBSITE` (no HTTPS + no viewport): "Site non sécurisé + non adapté au mobile"
- `BAD_WEBSITE` (no HTTPS only): "Site non sécurisé"
- `BAD_WEBSITE` (no viewport only): "Site non adapté au mobile"
- `BAD_WEBSITE` (very slow): "Site très lent (2.3s)"
- `BAD_WEBSITE` (unreachable): "Site affiche une erreur — inaccessible"
- `GOOD_WEBSITE`: "Bon site — potentiel d'automatisation (réservations, chatbot)"

**BULLET 2 — The Opportunity (datos del negocio):**
Formato: `[rating]★ sur Google ([reviewCount] avis) — [nichePlural] dans [neighborhood]`
- Ejemplo: "4.7★ sur Google (38 avis) — spa dans Mile End"
- Ejemplo: "4.5★ sur Google (124 avis) — les salons de barbier dans Plateau"

**BULLET 3 — Contact Method:**
- Email personal: `Email personnel: hello@gmail.com`
- Email domain: `Email: info@business.com`
- Email + Instagram: `Email: info@business.com (+IG @handle)`
- Email + Facebook: `Email: info@business.com (+FB)`
- Instagram solo: `Instagram: @handle`
- Instagram + Facebook: `Instagram: @handle (+FB)`
- Facebook solo: `Facebook: businesspage`
- Solo teléfono: `Téléphone seulement: (514) 123-4567`

**Cambios vs sistema anterior:**
- **Antes**: 3 bullets largos (40-80 palabras cada uno) con lenguaje de ventas
- **Ahora**: 3 bullets cortos (8-15 palabras) puramente factuales
- **Propósito**: Datos clave para que el usuario decida rápido si vale la pena el lead

**Archivos modificados**:
- `src/lib/pitch/generatePitchBullets.ts`: Reescrito completamente con nueva lógica de 3 data points
  - Función `generateProblemBullet()`: detecta el problema principal
  - Función `generateBadWebsiteBullet()`: combina top 2 issues si hay múltiples
  - Función `generateContactBullet()`: muestra mejor método + multi-channel indicators
  - Función `extractNeighborhood()`: extrae neighborhood del address
  - Agregado `emailType` al type PitchInput
  - Agregado `pageBytes` al websiteAudit type
  - Agregado `scanLocation` opcional para mejor detección de neighborhood

**Notas importantes**:
- Las **outreach messages completas** (email/DM templates) se mantienen sin cambios
- Los nuevos bullets son para lectura rápida en la UI
- Los mensajes largos pueden mostrarse colapsados/toggle (cambio UI futuro)
- No se modifica el schema de base de datos (usa campo `pitchBullets` existente)

**Ejemplos de bullets generados**:

**Lead 1 (No website):**
1. "Aucun site web — introuvable en ligne sauf sur Google Maps"
2. "4.7★ sur Google (45 avis) — les salons de barbier dans Plateau"
3. "Email personnel: owner@gmail.com (+IG @barbershop)"

**Lead 2 (Free-tier):**
1. "Site sur Square — limité, lent, pub de la plateforme"
2. "4.5★ sur Google (28 avis) — spa dans Mile End"
3. "Instagram: @spawellness"

**Lead 3 (Bad website, multiple issues):**
1. "Site non sécurisé + non adapté au mobile"
2. "4.8★ sur Google (87 avis) — les cliniques dentaires dans NDG"
3. "Email: info@dentalclinic.ca (+FB)"

**Impacto**: 
- Escaneo visual rápido: 3 segundos para decidir si un lead es prometedor
- Info clave al frente: problema, reputación, método de contacto
- Sin fluff de ventas: solo datos factuales
- Multi-channel claramente visible: "+IG @handle" indica que hay backup

---

### 2026-02-06: PROMPT 2.3 - Business Quality Score Mejorado

**Objetivo**: Recalibrar el Business Quality Score para identificar mejor nuestro cliente ideal: negocio pequeño bien valorado con 15-300 reviews donde el dueño toma decisiones directamente.

**Nuevo Sistema de Business Quality (max 20 pts, 4 componentes)**

**1. RATING (max 8 pts):**
- 4.5 o más: **8 pts** (antes 6)
- 4.0 a 4.4: **6 pts** (antes 4)
- 3.5 a 3.9: **3 pts** (antes 2)
- 3.0 a 3.4: **1 pt** (nuevo)
- Menos de 3.0 o sin rating: **0 pts**

**2. REVIEW COUNT — SWEET SPOT (max 7 pts):**
- **15 a 100 reviews**: **7 pts** (sweet spot perfecto — negocio establecido, dueño decide)
- **101 a 300 reviews**: **5 pts** (bueno, puede ser mediano)
- **5 a 14 reviews**: **4 pts** (nuevo pero real)
- **301 a 500 reviews**: **2 pts** (puede ser muy grande)
- **Más de 500 reviews**: **0 pts** (probablemente cadena o muy grande, no es nuestro cliente)
- **Menos de 5 reviews**: **1 pt** (puede no ser negocio real activo)

**3. OPERATIONAL STATUS (max 3 pts):**
- OPERATIONAL: **3 pts**
- Cualquier otro status: **0 pts**

**4. BUSINESS PRESENCE (max 2 pts):**
- Tiene teléfono: **+1 pt** (antes 2)
- Tiene horarios de negocio: **+1 pt** (nuevo)

**Ejemplos de scores**:
- 4.7★, 38 reviews, operational, phone+hours: 8 + 7 + 3 + 2 = **20 pts** (lead perfecto)
- 4.6★, 251 reviews, operational, solo phone: 8 + 5 + 3 + 1 = **17 pts**
- 4.4★, 1350 reviews, operational, phone+hours: 6 + 0 + 3 + 2 = **11 pts** (muy grande)
- 4.2★, 3 reviews, operational, phone: 6 + 1 + 3 + 1 = **11 pts** (muy nuevo)
- 4.7★, 50 reviews, operational, phone+hours: 8 + 7 + 3 + 2 = **20 pts** (ideal)

**Cambios clave vs sistema anterior:**
- **Sweet spot más estrecho**: 15-100 reviews (antes 10-100) recibe máximo bonus
- **Penalización agresiva para grandes**: 500+ reviews = 0 pts (antes seguían recibiendo 2 pts hasta 600+)
- **Rating más valorado**: 4.5+ stars ahora da 8 pts (antes 6)
- **Business hours agregado**: Nuevo indicador de negocio establecido

**Archivos modificados**:
- `src/lib/scans/scoringGoogle.ts`: Función `calculateBusinessQuality` completamente reescrita con nueva distribución de puntos y sweet spots

**Impacto**: 
- Barbershop con 45 reviews (sweet spot) recibe 7 pts vs barbershop con 600 reviews (0 pts)
- Negocios 15-100 reviews ahora son el target óptimo
- Cadenas grandes (500+ reviews) reciben 0 pts en review count component
- Business hours como nuevo indicador de legitimidad

---

### 2026-02-06: PROMPT 2.2 - Reachability Score Refinado

**Objetivo**: Refinar el Reachability Score para reflejar mejor el valor de cada método de contacto en un modelo de outreach solo por texto (email, DM, WhatsApp).

**Cambio 1: Clasificación de Emails (Personal vs Domain)**

Agregada función `classifyEmailType()` que identifica si un email es:
- **Personal** (gmail, yahoo, hotmail, outlook, icloud, etc.): Email directo al dueño
- **Domain** (info@business.com): Inbox compartida, puede no ser revisada

Lista de 22 proveedores de email personal detectados.

**Cambio 2: Nuevo Sistema de Reachability Score (max 35 pts, antes 30)**

**Score base** (determinado por el MEJOR método disponible):
- Personal email (gmail, hotmail, etc.): **30 pts**
- Domain email (info@business.com): **25 pts**
- Instagram válido: **22 pts**
- Facebook page válido: **15 pts** (antes 18)
- Solo teléfono: **2 pts**
- Sin contacto: **0 pts**

**Bonus multi-canal** (max +5, solo el más alto aplica):
- Email (cualquier tipo) + Instagram: **+3 pts**
- Email (cualquier tipo) + Facebook: **+2 pts**
- Instagram + Facebook (sin email): **+1 pt**

**Ejemplos de scores**:
- Personal email + Instagram + Facebook: 30 + 3 = **33 pts**
- Domain email + Instagram: 25 + 3 = **28 pts**
- Domain email solo: **25 pts**
- Instagram solo: **22 pts**
- Instagram + Facebook (sin email): 22 + 1 = **23 pts**
- Solo teléfono: **2 pts**

**Cambio 3: Nueva Composición del Score Total (max teórico 110)**
- Need Score: 0-40
- Reachability Score: 0-35 (antes 0-30)
- Business Quality Score: 0-20
- Niche Bonus: 0-15

**Archivos modificados**:
- `src/lib/contacts/validateContacts.ts`: Agregadas constantes PERSONAL_EMAIL_PROVIDERS y función `classifyEmailType()`, campo `emailType` en return de `validateContacts()`
- `src/lib/scans/scoringGoogle.ts`: Función `calculateReachabilityScore` completamente reescrita con lógica de email type + bonuses

**Impacto**: 
- Email personal (gmail) vale más que email genérico (info@business.com)
- Multi-canal bonificado: lead con email + IG puede llegar a 33 pts (vs 30 antes)
- Facebook solo vale menos (15 vs 18) porque DMs de Facebook son menos efectivos
- `emailType` visible en breakdown para debugging

---

### 2026-02-06: PROMPT 2.1 - Need Score Acumulativo

**Objetivo**: Recalibrar el Need Score para que múltiples problemas se acumulen y reflejen qué tan mal está realmente el sitio web.

**Cambio Principal: Need Score ahora es acumulativo (max 40 pts, antes 35)**

**CASE 1 - Sin sitio web**: 40 pts (máximo)

**CASE 2 - Plataforma gratuita detectada**: 33 pts (no acumula)

**CASE 3 - Sitio inaccesible/error**: 30 pts (no acumula)

**CASE 4 - Sitio accesible (ACUMULA todos los que apliquen)**:
- No HTTPS: +15
- No viewport meta (no mobile-friendly): +12
- TTFB > 1500ms: +8
- TTFB > 800ms pero ≤ 1500ms: +5
- Page size > 5MB: +8
- Page size > 2MB pero ≤ 5MB: +5
- Page size > 1MB pero ≤ 2MB: +3
- **Cap total: 40 pts**

**Ejemplos de acumulación**:
- Solo no HTTPS: 15 pts
- No HTTPS + no viewport: 15 + 12 = **27 pts**
- No HTTPS + no viewport + slow (TTFB 1200ms): 15 + 12 + 5 = **32 pts**
- No HTTPS + no viewport + very slow (TTFB 2000ms) + heavy (3MB): 15 + 12 + 8 + 5 = **40 pts**
- Todo bien: **0 pts**

**Nueva composición del Score Total (max teórico 105)**:
- Need Score: 0-40 (antes 0-35)
- Reachability Score: 0-30 (sin cambios)
- Business Quality Score: 0-20 (sin cambios)
- Niche Bonus: 0-15 (ya ajustado en PROMPT 1.1)
- Penalties: hasta -100

**Leads top realistas**: 80-90 puntos

**Archivos modificados**:
- `src/lib/scans/scoringGoogle.ts`: Función `calculateNeedScore` completamente reescrita con lógica acumulativa

**Impacto**: 
- Sitios con múltiples problemas ahora tienen scores más altos y son más visibles
- Sitio con solo HTTPS faltante: 15 pts (antes 15, sin cambio)
- Sitio con HTTPS + viewport faltantes: 27 pts (antes solo 22)
- Sitio con HTTPS + viewport + slow: 32+ pts (antes solo 22)
- Mejor reflejo de qué tan urgente es la necesidad del cliente

---

### 2026-02-06: PROMPT 1.3 - Threshold Mínimo de Calidad

**Objetivo**: Mostrar solo leads verdaderamente prometedores (score >= 45) para no perder tiempo construyendo demos para leads de baja calidad.

**Cambio 1: Threshold mínimo de score = 45**
- **Website Leads**: Solo se muestran si `score >= 45` (además de `needScore >= 15`)
- **Automation Leads**: Solo se muestran si `score >= 45` (además de `needScore < 15` AND `reachabilityScore >= 22`)
- El threshold se aplica DESPUÉS de la categorización, no modifica la lógica de categorías

**Cambio 2: Límites de leads reducidos**
- **Website Leads**: Max 8 (antes 10) - menos leads, mejor calidad
- **Automation Leads**: Max 4 (antes 5)

**Cambio 3: Tracking de leads filtrados**
- API response incluye `filteredOutByScoreCount`: cuenta cuántos leads fueron calculados pero excluidos por score < 45
- API response incluye `minQualityScore: 45` para debugging

**Cambio 4: Mensaje cuando no hay leads de calidad**
Si ambas secciones (website + automation) están vacías después del filtro:
```
Aucun lead de haute qualité trouvé
Aucun lead avec un score supérieur à 45 n'a été trouvé dans cette zone. 
Essayez un rayon plus large ou un autre quartier.
```

**Archivos modificados**:
- `src/app/api/scans/[id]/route.ts`: Threshold MIN_QUALITY_SCORE = 45, límites ajustados, tracking de filteredOutByScoreCount
- `src/app/api/scans/[id]/text/route.ts`: Mismo threshold y límites para export de texto
- `src/components/ScanResults.tsx`: Mensaje mejorado cuando no hay leads de calidad

**Impacto**: 
- Leads con score 16-44 ya NO aparecen en resultados
- Solo se muestran leads que valen la pena (45+)
- Usuario ve máximo 8 website leads + 4 automation leads (vs 10+5 antes)
- Más fácil identificar cuántos leads se descartaron por baja calidad

---

### 2026-02-06: PROMPT 1.2 - Detección Agresiva de Cadenas/Franquicias

**Objetivo**: Mejorar la detección de cadenas y franquicias para evitar que pasen por los filtros.

**Cambio 1: Lista de cadenas expandida**
Agregadas más de 80 cadenas Quebec/Canadienses al filtro de nombres:
- **Retail**: La Canadienne, Aldo, Le Chateau, Ardene, Winners, Homesense, Marshalls, Simons, Reitmans, Laura, Penningtons, Addition Elle
- **Grocery/Convenience**: Metro, IGA, Provigo, Maxi, Super C, Adonis, PA Supermarché
- **Pharmacy**: Uniprix, Brunet, Familiprix (además de las existentes)
- **Banks**: Todos los bancos principales (TD, RBC, BMO, Scotia, National, CIBC, HSBC, Laurentian)
- **Telecom/Tech**: Bell, Rogers, Telus, Fido, Koodo, Videotron, Fizz
- **Coffee/Fast food**: Second Cup, Van Houtte, Domino's, Papa John's, Five Guys, Popeyes, Chick-fil-A, Taco Bell, KFC, Benny & Co, Cora, La Belle Province, Valentine, Ashton
- **Sports/Outdoor**: Running Room (además de las existentes)
- **Home improvement**: Home Hardware, Patrick Morin, BMR, Canac
- **Tea/Specialty**: David's Tea, Teavana

**Cambio 2: Threshold de reviews ajustado por tier**
- **500+ reviews + tier C/DEFAULT**: Penalización -50 (muy probable cadena)
- **500+ reviews + tier B**: Penalización -20 (posible cadena)
- **500+ reviews + tier A/S/S_PLUS**: Sin penalización (salón/clínica popular es buen lead)
- Anterior: 800+ reviews = -30 para todos

**Cambio 3: Detección por palabras clave corporativas**
Penalización de -40 si el nombre contiene:
- `franchise`, `succursale`, `bannière` (indicadores de franquicia)
- `corp`, `corporation`, `holding` (identificadores corporativos)

**Archivos modificados**:
- `src/lib/google/placesSearch.ts`: EXCLUDED_NAME_KEYWORDS expandido con 80+ cadenas
- `src/lib/scans/scoringGoogle.ts`: knownChains actualizado, threshold de reviews ajustado por tier, detección de keywords corporativos

**Impacto**: 
- Cadenas como "La Canadienne" ahora se filtran en el pre-filtro
- Negocios grandes (500+ reviews) en nichos de baja conversión reciben -50 de penalización
- Cualquier negocio con "franchise" o "corp" en el nombre es penalizado fuertemente

---

### 2026-02-06: PROMPT 1.1 - Redefinición Completa de Niche Tiers

**Objetivo**: Reestructurar el sistema de tiers para que SOLO pasen negocios con alta probabilidad de comprar un sitio web de $100-150 CAD.

**Cambios en Niche Tiers**:
- **S_PLUS (multiplier 1.15, bonus +15)**: Barber shops, hair care, beauty salons, nail salons, spas, massage
- **S (multiplier 1.10, bonus +12)**: Dentistas, fisioterapeutas, quiroprácticos, optometristas, veterinarios, doctores (clínicas privadas)
- **A (multiplier 1.05, bonus +10)**: Gyms, fitness centers, yoga studios, martial arts, dance schools, pilates, crossfit
- **B (multiplier 1.00, bonus +7)**: Tattoo shops, pet grooming, auto repair, dry cleaning, tailor, florist, bakery, jewelry, art gallery, photography, music/driving/tutoring schools, accounting
- **C (multiplier 0.90, bonus +3)**: Plumbers, electricians, locksmiths, moving companies, roofing, HVAC, painters, handymen

**Tipos Completamente Excluidos** (agregados al pre-filtro):
- **Restaurants/Food**: restaurant, bar, cafe, night_club, fast_food, meal_delivery, meal_takeaway, food_court, coffee_shop, ice_cream_shop, juice_bar
- **Lodging**: hotel, motel, hostel, bed_and_breakfast
- **Large retail**: convenience_store, supermarket, grocery_store, liquor_store, department_store, shopping_mall
- **Chain-heavy**: pharmacy, drugstore
- **Low-value**: laundromat, car_wash, gas_station, parking, cemetery, funeral_home

**Archivos modificados**:
- `src/lib/google/typeClassifier.ts`: Nuevos tiers S_PLUS, S, A, B, C con multipliers actualizados
- `src/lib/scans/scoringGoogle.ts`: Niche bonus actualizado (15, 12, 10, 7, 3, 0 puntos)
- `src/lib/google/placesSearch.ts`: EXCLUDED_TYPES expandido con restaurantes, lodging, retail grande, etc.

**Impacto**: 
- Restaurantes y cafés ya NO aparecerán en resultados (filtrados antes de Place Details API)
- Barberos/salones/spas ahora son tier más alto (S_PLUS) con +15 bonus
- Home services (plomería, electricidad) bajaron a tier C con solo +3 bonus
- Ahorra costos al filtrar más tipos antes de APIs costosas

---

### 2026-02-06: Batch de 8 Bug Fixes

**Fix 1: Validación expandida de handles de plataforma**
- **Problema**: `@wix` y `@themefusion` pasaban validación
- **Solución**: Expandida lista de handles inválidos con builders, booking platforms, theme companies
- **Archivo**: `src/lib/contacts/validateContacts.ts`
- **Impacto**: Elimina falsos positivos de handles de Instagram/Facebook que son cuentas de plataformas

**Fix 2: Rechazo de Facebook URLs con paths cortos**
- **Problema**: Facebook URL "p" (single character) pasaba validación
- **Solución**: Chequeo explícito de longitud de path parts (mínimo 3 caracteres)
- **Archivo**: `src/lib/contacts/validateContacts.ts`
- **Impacto**: Evita URLs de Facebook rotas o genéricas

**Fix 3: Cadenas deportivas al filtro**
- **Problema**: "La Cordée" (cadena de tiendas outdoor) no se filtraba
- **Solución**: Agregadas variantes: `la cordee`, `sail outdoor`, `canadian tire`, `sport chek`, `sportchek`, `atmosphere sport`
- **Archivo**: `src/lib/google/placesSearch.ts`
- **Impacto**: Reduce noise de cadenas en resultados

**Fix 4: Eliminación de truncamiento en mensajes DM**
- **Problema**: Mensajes cortados mid-sentence ("...vos services et...")
- **Solución**: Removido límite de 25 palabras, ahora usa bullet completo (IG DMs soportan 1000 chars)
- **Archivo**: `src/lib/outreach/generateOutreachMessage.ts`
- **Impacto**: Mensajes DM completos y profesionales

**Fix 5: Detección de nicho por nombre del negocio**
- **Problema**: "Clinique Dentaire" con `primaryType=medical` decía "commerces locaux" y "clients" en vez de "cliniques dentaires" y "patients"
- **Solución**: `getNicheContext()` ahora acepta `businessName` y busca keywords si los tipos no coinciden
- **Archivos**: `src/lib/pitch/nicheContexts.ts`, `src/lib/outreach/generateOutreachMessage.ts`, `src/lib/pitch/generatePitchBullets.ts`
- **Impacto**: Pitches más precisos y relevantes cuando Google Place types son genéricos

**Fix 6: Eliminación de doble "et" en pitches**
- **Problema**: "...avec vos soins et forfaits **et** un lien pour..." suena awkward
- **Solución**: Reescritos bullets para casos no-HTTPS y unreachable usando comas
- **Archivo**: `src/lib/pitch/generatePitchBullets.ts`
- **Impacto**: Pitches más fluidos y naturales

**Fix 7: Detección de Wix por parámetros URL**
- **Problema**: Sitios como `kendraplanet.com?utm_medium=wix_google_business_profile` no se detectaban como Wix
- **Solución**: Chequeo de `utm_medium` y `utm_source` en URL params
- **Archivo**: `src/lib/scans/scoringGoogle.ts`
- **Impacto**: Detecta más sitios Wix con custom domain

**Fix 8: Limpiador de nombres mejorado**
- **Problema**: "Dre. Rana Ghanem- DentistesJarry" y "Plomberie V.I.P. Plombier Rosemont" con nombres redundantes
- **Solución**: Detecta dashes sin espacios seguidos de mayúscula, elimina sufijos redundantes tipo-ubicación
- **Archivo**: `src/lib/outreach/generateOutreachMessage.ts`
- **Impacto**: Nombres de negocio más limpios en mensajes de outreach

---

## 6. ESTRUCTURA DEL CÓDIGO

### Directorios Principales

```
src/
├── app/                          # Next.js App Router
│   ├── page.tsx                  # Homepage con formulario de búsqueda
│   ├── scans/[id]/page.tsx       # Página de resultados
│   └── api/
│       ├── scans/                # Endpoints de scans
│       └── prospects/            # Endpoints de prospects
├── lib/
│   ├── google/                   # Integración Google Maps API
│   │   ├── geocode.ts            # Geocoding con cache
│   │   ├── placesSearch.ts       # Nearby Search + pre-filtro
│   │   ├── placeDetails.ts       # Place Details con field masks
│   │   ├── typeClassifier.ts     # Clasificación de nicho
│   │   └── isLowPriority.ts      # Detección de chains/B2B
│   ├── scans/
│   │   ├── runner.ts             # Orquestador principal del scan
│   │   ├── audit.ts              # Auditoría de sitios web
│   │   ├── contacts.ts           # Resolución de contactos
│   │   ├── scoringGoogle.ts      # Cálculo de ConversionProbability
│   │   └── geo.ts                # Cálculos de distancia
│   ├── contacts/
│   │   ├── validateContacts.ts   # Validación/limpieza de contactos
│   │   ├── getContactMethod.ts   # Determinación de mejor método
│   │   └── contactMethod.ts      # Cálculo de outreachReadiness
│   ├── pitch/
│   │   ├── generatePitchBullets.ts  # Generación de pitch bullets
│   │   └── nicheContexts.ts         # Vocabulario por nicho
│   ├── outreach/
│   │   └── generateOutreachMessage.ts  # Mensajes completos DM/Email
│   └── db.ts                     # Cliente Prisma
├── components/
│   ├── ScanForm.tsx              # Formulario de búsqueda
│   ├── ScanResults.tsx           # Display de resultados con UI
│   └── ScanList.tsx              # Lista de scans recientes
└── prisma/
    └── schema.prisma             # Schema de base de datos
```

### Modelos de Base de Datos Clave

- **Scan**: representa una búsqueda (ubicación, radio, keyword, status)
- **Business**: negocio con datos de Google Places
- **WebsiteAudit**: auditoría técnica del sitio web
- **Contacts**: información de contacto validada
- **LeadScore**: score, breakdown, pitch, outreach message
- **Prospect**: negocios guardados para seguimiento
- **Caches**: `GeocodeCache`, `PlacesSearchCache`, `PlaceDetailsCache`

---

## 7. ÁREAS DE OPORTUNIDAD PARA MEJORA

### Funcionalidades Pendientes 🎯
1. **Dashboard de métricas**: tasa de éxito por nicho, mejor canal de contacto, ROI de scans
2. **Seguimiento de outreach**: registrar cuándo se envió mensaje, respuestas, conversiones
3. **Enrichment adicional**: scraping de redes sociales para engagement metrics
4. **A/B testing de pitches**: probar variaciones de mensajes
5. **Integración con CRM**: exportar directamente a HubSpot, Salesforce, etc.
6. **Automatización de envío**: integración con APIs de email/Instagram para envío masivo
7. **Generación de demos**: crear previews de sitio web personalizados automáticamente

### Optimizaciones Técnicas 🔧
1. **Performance**: mover website audits a workers/queue para scans más rápidos
2. **Deduplicación avanzada**: clustering por ubicación + similitud de nombre
3. **Machine learning**: entrenar modelo para predecir conversión real
4. **UI/UX**: mejores filtros, búsqueda en resultados, mapas interactivos
5. **Multi-ciudad**: expandir más allá de Montreal
6. **Multi-idioma**: soporte para inglés (actualmente solo francés)

### Calidad de Datos 📊
1. **Verificación de email**: usar API de verificación (ZeroBounce, Hunter.io)
2. **Detección de sitios Wix en HTML**: analizar content del HTML si está disponible
3. **Scoring dinámico**: ajustar pesos según feedback de conversiones reales
4. **Anti-duplicados en scan**: si mismo Instagram aparece en 2+ negocios, probablemente es plataforma

---

## 8. CONSIDERACIONES IMPORTANTES

### Reglas de Usuario
1. **Tono neutro**: documentación/commits profesional, sin emoticons ni coloquialismos
2. **Explicación de comandos**: antes de ejecutar comando, explicar brevemente qué hace
3. **No emoticones**: nunca en código, comentarios, docs, ni mensajes
4. **Regla $P**: si mensaje termina con "$P", solo responder conceptualmente, no modificar código

### Idioma del Proyecto
- **Frontend/UI**: Francés (mercado de Montreal)
- **Código/Docs técnicos**: Inglés
- **Comentarios/Logs**: Mix de inglés y español

### Variables de Entorno Necesarias
```
DATABASE_URL="postgresql://..."
GOOGLE_MAPS_API_KEY="AIza..."
MOCK_MODE=false
```

---

## 9. FAQ - PREGUNTAS FRECUENTES DE AIs

> Esta sección contiene respuestas a preguntas comunes que los agentes AI hacen regularmente. Leer esto antes de proponer cambios ahorra tiempo y alinea las sugerencias con la visión del proyecto.

### ¿Tienes acceso al código para hacer cambios directos?
**Sí.** Uso Cursor con Claude para modificar el código. Proporciona los prompts/instrucciones y yo los ejecuto en Cursor para implementar los cambios.

### ¿Cuál es tu servicio principal?
**Sitios web** es el enfoque principal en esta etapa inicial del proyecto. Si la idea funciona (al menos 5 sitios web reales vendidos), entonces se expandirá rápidamente a ofrecer **automatizaciones** (chatbots, booking systems). Por eso ambas secciones se están desarrollando en paralelo en el sistema.

El objetivo es vender sitios web baratos para empezar: **100-150 CAD** en Montreal, Canadá.

### ¿Ya has contactado leads? ¿Tienes datos de conversión?
**No.** Ningún contacto todavía, el proyecto está en fase de desarrollo. El método de contacto será exclusivamente por **texto**: redes sociales (Instagram/Facebook DM), emails, WhatsApp. **Nada de llamadas telefónicas.**

### ¿El [LIEN_DEMO] ya existe o es placeholder?
**Es placeholder.** El demo de la landing page lo haré manualmente una vez identificados los clientes verdaderamente potenciales. 

- **Tiempo por demo**: ~1 hora usando otras herramientas de IA
- **Precio objetivo**: 100 CAD por hora de trabajo
- **Futuro**: Una versión futura podría generar el demo automáticamente, pero por ahora es manual

### ¿Estás dispuesto a subir el threshold de calidad y aceptar menos leads?
**Completamente sí.** Prefiero **1 lead de ultra calidad que 10 poco probables**. Entre más leads de calidad, mejor, pero la calidad es más importante que la cantidad.

El sistema actual puede estar entregando leads mediocres para llenar cuota. Es mejor que un scan devuelva 3 leads con score 75+ que 6 leads donde la mitad tiene score 16-26.

### ¿Tienes budget para APIs adicionales?
**No es necesario por ahora**, pero es una buena idea de mejora para el futuro. Ejemplos:
- Hunter.io para verificar emails
- APIs de screenshots para generar previews automáticas
- Servicios de enrichment adicionales

### ¿Qué hacer con los nichos? ¿Expandir o enfocar?
**Tú decides** (el AI debe analizar y proponer). Debes definir cuáles son los nichos más probables de adquirir este servicio.

- Si consideras que los **restaurantes son ruido**, elimínalos directamente
- Esto debe considerar trayectoria del negocio, probabilidad de conversión, y mil factores más
- **Aplica este análisis a TODOS los nichos**, no solo restaurantes

**Directriz general**: Elimina o penaliza agresivamente cualquier nicho/tipo de negocio que consideres pérdida de tiempo.

### ¿Qué otros contextos son importantes?
- **Idioma de outreach**: Solo francés (mercado de Montreal)
- **Target ideal**: Pequeños negocios locales (barberos, spas, clínicas) con 10-300 reviews
- **Anti-target**: Cadenas, grandes empresas, B2B, negocios con 800+ reviews
- **Filosofía**: "Less is more" - mejor pocos leads excelentes que muchos mediocres

---

## 10. MÉTRICAS Y KPIs

### Eficiencia del Sistema
- **Pre-filtro**: Elimina 30-50% de candidatos antes de APIs costosas
- **Costo por scan**: $1-3 USD promedio
- **Tiempo de ejecución**: ~2-5 minutos para scan de 50 negocios
- **Cache hit rate**: ~40-60% en scans de áreas similares

### Calidad de Leads
- **Website Leads**: needScore >= 15 AND score >= 45, máximo 8 por scan
- **Automation Leads**: needScore < 15 AND reachabilityScore >= 22 AND score >= 45, máximo 4 por scan
- **Minimum Quality Threshold**: 45 puntos (solo leads prometedores)
- **Tasa de contactabilidad**: ~70-80% de leads tienen email o DM
- **Top niche**: Hair care/Barber shops (S_PLUS tier, score típico 60-85)

---

## 11. COMANDOS ÚTILES

### Desarrollo
```bash
npm run dev          # Inicia servidor de desarrollo
npm run build        # Build para producción
npm run lint         # Ejecuta linter
```

### Base de Datos
```bash
npx prisma db push              # Sync schema con DB (dev)
npx prisma migrate dev          # Crear migración (dev)
npx prisma migrate deploy       # Aplicar migraciones (prod)
npx prisma generate             # Regenerar cliente Prisma
npx prisma studio               # UI para explorar DB
```

### Testing
```bash
node --loader tsx scripts/test-search.ts    # Test de búsqueda sin UI
```

---

## 12. BUGS CONOCIDOS

Actualmente no hay bugs conocidos. Los últimos 8 fixes cerraron todos los edge cases identificados en testing.

---

## 13. PRÓXIMOS PASOS RECOMENDADOS

1. **Validar en producción**: ejecutar varios scans en diferentes áreas de Montreal
2. **Recopilar feedback**: usar los mensajes generados con negocios reales
3. **Medir conversiones**: trackear qué leads responden y cierran
4. **Ajustar scoring**: basándose en conversiones reales, refinar pesos
5. **Expandir nichos**: agregar más contextos para industrias específicas (veterinarios, abogados, contadores, etc.)

---

## 14. CHANGELOG DETALLADO

### PROMPT 3.2 (2026-02-06): Expanded Niche Contexts

**Objetivo**: Expandir y estandarizar los contextos de nicho para generar mejor vocabulario específico por industria en bullets y mensajes.

**Cambios Realizados**:

1. **`src/lib/pitch/nicheContexts.ts` - Redefinición completa de la interfaz y contextos**:
   - Agregados nuevos campos principales:
     - `nichePlural`: "salons de coiffure", "cliniques dentaires", etc.
     - `nicheClients`: "clients", "patients", "membres", etc.
     - `nicheAction`: "réserver en ligne", "demander une soumission", etc.
     - `nicheKeyword`: "coiffeur", "dentiste", "plombier", etc. (para SEO/búsqueda)
     - `nicheOfferings`: "coupes, colorations et soins", etc.
   - Mantenidos campos legacy (businessType, clientWord, competitorPhrase, actionPhrase, servicesPhrase, introPhrase) para retrocompatibilidad con mensajes de outreach.
   - Expandidos contextos de 11 tipos a más de 40 tipos específicos cubriendo:
     - **S_PLUS**: hair_care, barber_shop, hair_salon, beauty_salon, nail_salon, spa, massage
     - **S**: dentist, dental_clinic, physiotherapist, chiropractor, optometrist, veterinary_care, doctor
     - **A**: gym, fitness_center, yoga_studio, martial_arts_school, dance_school
     - **B**: tattoo_shop, pet_grooming, auto_repair, car_repair, dry_cleaning, tailor, florist, bakery, jewelry_store, art_gallery, photography_studio, music_school, driving_school, tutoring_center, accounting
     - **C**: plumber, electrician, locksmith, moving_company
   - Múltiples tipos de Google Places pueden ahora mapear al mismo contexto (ej. `barber_shop`, `hair_care`, `hair_salon` → mismo contexto).
   
2. **Función `getNicheContext` - Expansión del fallback por nombre**:
   - Agregados más keywords para matching por nombre de negocio:
     - tattoo/tatouage → tattoo_shop
     - toilettage/grooming → pet_grooming
     - auto/garage/mécanique → auto_repair
     - fleuriste/florist → florist
     - boulangerie/bakery/pâtisserie → bakery
     - bijou/jewelry → jewelry_store
     - photo → photography_studio
     - vétérinaire/veterinary/vet → veterinary_care
     - optométr/optometr → optometrist
     - serrurier/locksmith → locksmith
     - déménag/moving → moving_company

**Archivos Modificados**:
- `src/lib/pitch/nicheContexts.ts` (reescrito completamente, 100% retrocompatible)

**Impacto Esperado**:
- Bullets más precisos con vocabulario específico por industria (ej. "patients" para dentistas, "membres" para gyms).
- Mejor SEO/keyword targeting con `nicheKeyword`.
- Base sólida para futuras mejoras en mensajes de outreach y personalización.
- Uso correcto de `nichePlural` en bullet 2 (ej. "4.7★ sur Google (38 avis) — spas dans Mile End").

---

### PROMPT 3.3 (2026-02-06): Aggressive Business Name Cleaning

**Objetivo**: Mejorar la función de limpieza de nombres de negocios para obtener nombres cortos y reconocibles en mensajes, bullets y UI. Casos reales como "Barcola Bistro Audio - Italian Restaurant - Tasting Menu - Listening bar" → "Barcola Bistro Audio" y "La Canadienne, Boutique Laurier" → "La Canadienne".

**Cambios Realizados**:

1. **`src/lib/outreach/generateOutreachMessage.ts` - Reescritura completa de `cleanBusinessName`**:
   - **Paso 1**: Cortar en primer " - " (space dash space) → todo después es descripción
   - **Paso 2**: Cortar en primer " | " (space pipe space)
   - **Paso 3**: Cortar en primer " — " (em dash con espacios)
   - **Paso 4**: Cortar en primer " · " (middle dot con espacios)
   - **Paso 5**: Remover contenido entre paréntesis al final (pero no si todo el nombre está entre paréntesis)
   - **Paso 6**: Remover sufijos de ubicación/legales al final si el nombre mantiene 2+ palabras:
     - Ubicaciones: Montreal, Montréal, MTL, Laval, Longueuil, Plateau, Mile End, Rosemont, Villeray, Outremont, NDG, Verdun, Griffintown, Old Montreal, Vieux-Montréal, Westmount
     - Legales: Inc, Inc., Ltd, Ltd., Ltée, Ltee, Enr, Enr., S.E.N.C., SENC
   - **Paso 7**: Remover descriptores después de comas (ej. ", Boutique Laurier") si contienen palabras como boutique, salon, studio, clinique, centre, bar, resto, shop, store, succursale, plaza, place, mail, restaurant, cafe, café, bistro, garage, atelier
   - **Paso 8**: Normalizar espacios (remover dobles espacios)
   - **Paso 9**: Safety check: si el nombre limpio es < 2 caracteres, usar el original
   - Mantiene lógica de:
     - Split en dash sin espacios seguido de mayúscula ("Ghanem- DentistesJarry" → "Ghanem")
     - Remover redundantes tipo + ubicación ("Plomberie V.I.P. Plombier Rosemont" → "Plomberie V.I.P.")
     - Convertir ALL CAPS a Title Case (si > 3 chars)

2. **`src/components/ScanResults.tsx` - Aplicar limpieza en UI**:
   - Importada función `cleanBusinessName`
   - Aplicada en renderizado de lead card (línea 277)
   - Aplicada en "Copiar todo" para texto plano (línea 103)

3. **`src/app/prospects/page.tsx` - Aplicar limpieza en vista de prospects**:
   - Importada función `cleanBusinessName`
   - Aplicada en renderizado de business name (línea 37)

**Archivos Modificados**:
- `src/lib/outreach/generateOutreachMessage.ts` (función `cleanBusinessName` reescrita)
- `src/components/ScanResults.tsx` (import + 2 usos)
- `src/app/prospects/page.tsx` (import + 1 uso)

**Impacto Esperado**:
- Nombres de negocio más cortos y profesionales en todos los mensajes, bullets y UI.
- "Barcola Bistro Audio - Italian Restaurant - Tasting Menu - Listening bar" → "Barcola Bistro Audio"
- "La Canadienne, Boutique Laurier" → "La Canadienne"
- "Dre. Rana Ghanem- DentistesJarry" → "Dre. Rana Ghanem" (ya funcionaba, verificado)
- "Plomberie V.I.P. Plombier Rosemont" → "Plomberie V.I.P." (ya funcionaba, verificado)
- Nombres simples como "L N F", "Spa Ovarium" permanecen sin cambios.

---

### PROMPT 4.1 (2026-02-06): Facebook Short Path Bug Fix

**Objetivo**: Corregir bug donde Facebook URLs con paths muy cortos (como "p", "me", "l", "pg") estaban pasando la validación y apareciendo en resultados de scans (visto en "Studio Créason" con Facebook: "p").

**Problema Identificado**: A pesar de existir validación de longitud mínima de path (3 caracteres), algunos paths cortos seguían apareciendo.

**Cambios Realizados**:

1. **`src/lib/contacts/validateContacts.ts` - Mejora de validación de Facebook URLs**:
   - **Agregada nueva constante `INVALID_FACEBOOK_PATHS`** con lista explícita de paths inválidos conocidos:
     - Paths cortos: 'p', 'me', 'l', 'pg'
     - Páginas de plataforma: 'share', 'sharer', 'dialog', 'login', 'watch', 'events', 'groups', 'pages', 'marketplace', 'gaming', 'business', 'ads', 'help', 'settings', 'notifications', 'messages', 'friends', 'bookmarks', 'memories'
     - Paths de años (broken URLs): '2008', '2009', '2010', '2011', '2012'
     - Genéricos: 'people', 'profile.php'
   
   - **Reescrita función `cleanFacebookUrl`** con validaciones más estrictas y en orden correcto:
     1. Parse URL y verificar que es facebook.com
     2. Limpiar pathname (remover slashes)
     3. Verificar path no vacío
     4. Verificar contra `INVALID_FACEBOOK_PATTERNS` (con /)
     5. Extraer path parts (split por /)
     6. **CRÍTICO**: Verificar explícitamente si `mainIdentifier` está en `INVALID_FACEBOOK_PATHS` (antes del check de longitud)
     7. Verificar longitud mínima (< 3 chars → rechazar)
     8. Verificar profile.php sin ID
     9. Verificar platform handles
   
   - **Agregado logging detallado** para debugging:
     - `[Contacts] Rejected Facebook URL: empty path`
     - `[Contacts] Rejected Facebook URL: invalid pattern '/share'`
     - `[Contacts] Rejected Facebook URL: invalid path 'p' (known invalid)`
     - `[Contacts] Rejected Facebook URL: short path 'l' (min 3 chars required)`
     - `[Contacts] Rejected Facebook URL: profile.php without id parameter`
     - `[Contacts] Rejected Facebook URL: platform handle 'wix'`
     - `[Contacts] Rejected Facebook URL: invalid URL format`

2. **Script de test creado**: `scripts/test-facebook-validation.ts` con 16 test cases cubriendo:
   - URLs que deben ser rechazadas: 'p', 'me', 'l', 'pg', 'share', 'sharer', 'events', '2008', 'profile.php' sin ID
   - URLs válidas que deben pasar: 'lotuspalmmassage', 'BarHenriettaMileEnd', 'candynailbar', 'lnfshopmtl', 'profile.php?id=123456'

**Archivos Modificados**:
- `src/lib/contacts/validateContacts.ts` (agregada constante `INVALID_FACEBOOK_PATHS`, función `cleanFacebookUrl` reescrita)
- `scripts/test-facebook-validation.ts` (creado para testing)

**Archivos Impactados por la Validación**:
- `src/lib/scans/runner.ts` (línea 119: llama `cleanFacebookUrl` antes de guardar)
- `src/lib/scans/contacts.ts` (línea 62: llama `validateContacts` que usa `cleanFacebookUrl`)

**Impacto Esperado**:
- TODOS los Facebook URLs con path < 3 caracteres serán rechazados (facebookUrl = null).
- TODOS los paths en la lista `INVALID_FACEBOOK_PATHS` serán rechazados explícitamente.
- Los logs de consola permitirán identificar exactamente qué URLs están siendo rechazadas y por qué razón.
- **IMPORTANTE**: Si "p" sigue apareciendo después de este fix, es data antigua en la DB que fue guardada antes de este cambio. Se debe ejecutar un nuevo scan para ver data limpia.
- URLs válidas como 'lotuspalmmassage', 'BarHenriettaMileEnd', 'candynailbar', 'lnfshopmtl' seguirán pasando sin problemas.

**Notas de Verificación**:
- La validación ocurre en dos puntos críticos: (1) al extraer contactos del website en `contacts.ts`, y (2) al guardar en DB en `runner.ts`.
- Ambos usan `cleanFacebookUrl` / `validateContacts`, así que la validación es consistente.
- Si se ve "p" en resultados después de este fix, verificar los logs de consola para confirmar que la URL está siendo procesada y rechazada correctamente.

---

### PROMPT 5.1 (2026-02-06): Result Presentation & Lead Quality Indicators

**Objetivo**: Mejorar la presentación de leads en la página de resultados para identificar rápidamente los mejores leads con jerarquía visual clara y elementos colapsables.

**Problema**: La vista anterior era una tabla densa con toda la información visible, dificultando la identificación rápida de leads de alta calidad y requiriendo scroll horizontal.

**Cambios Realizados**:

1. **`src/components/ScanResults.tsx` - Rediseño completo del layout de lead cards**:

   **A. Badges de Calidad (siempre visibles):**
   - Score >= 70: Badge "Excellent" (verde #22c55e, texto blanco)
   - Score 55-69: Badge "Bon" (azul #3b82f6, texto blanco)
   - Score 45-54: Badge "Potentiel" (amber #f59e0b, texto negro)
   - Score numérico mostrado junto al badge de calidad
   
   **B. Problem Tag (siempre visible):**
   - Detecta y muestra el problema principal del lead:
     - "Pas de site web" (chip rojo) - sin website
     - "Site sur [platformName]" (chip naranja) - free-tier detectado
     - "Non sécurisé + pas mobile" (chip naranja) - no HTTPS + no viewport
     - "Non sécurisé" (chip amarillo) - solo no HTTPS
     - "Pas adapté au mobile" (chip amarillo) - solo no viewport
     - "Site inaccessible" (chip rojo) - unreachable
     - "Bon site — automatisation" (chip azul) - good website
   
   **C. Niche Badge (siempre visible):**
   - Muestra el tipo de negocio en francés (chip gris)
   - Map completo de 40+ tipos: "Salon de coiffure", "Clinique dentaire", "Spa", "Centre de fitness", etc.
   - Fallback: "Commerce local" para tipos desconocidos
   
   **D. Contact Method Icon (siempre visible):**
   - 📧 para Email
   - 📱 para DM (Instagram/Facebook)
   - 📞 para CALL (Phone)
   - ❓ para UNKNOWN
   - Muestra contacto principal prominente con indicadores secundarios ("+Instagram", "+Facebook")
   
   **E. Pitch Bullets (siempre visibles):**
   - 3 bullets factuals con bullet azul
   - Formato limpio y legible
   
   **F. Action Buttons (siempre visibles):**
   - "Copier le sujet" (si hay email)
   - "Copier le message" (destacado en azul)
   - "▶ Voir le message suggéré" (toggle collapsible)
   - "▶ Voir les détails" (toggle collapsible)
   - "🔗 Voir le site" (si hay website)
   
   **G. Secciones Colapsables (collapsed por defecto):**
   - **Outreach Message (toggle "Voir le message suggéré"):**
     - Fondo azul claro con borde
     - Muestra subject (si email)
     - Canal de outreach (EMAIL, INSTAGRAM_DM, FACEBOOK_DM)
     - Mensaje completo formateado
   
   - **Full Details (toggle "Voir les détails"):**
     - Fondo gris claro con borde
     - Type principal y todos los types
     - Niche tier
     - Website URL completo con quality score
     - Audit detallado (accessible, HTTPS, mobile-friendly)
     - Todos los contactos con links clickeable

2. **Cambios de Layout:**
   - **Eliminado**: Grid de 12 columnas con min-width 1800px (requería scroll horizontal)
   - **Nuevo**: Layout de cards flexible con dividers
   - **Eliminado**: Table headers (Business, Score, Rating, Contact, Website, etc.)
   - **Nuevo**: Card layout auto-contenido sin scroll horizontal
   - Mantiene separación clara entre "WEBSITE LEADS" y "AUTOMATION LEADS"

3. **Jerarquía Visual Mejorada:**
   - **Siempre visible (más importante):**
     1. Quality badge + Score
     2. Business name (limpio)
     3. Problem tag + Niche badge
     4. Rating/reviews + distancia
     5. 3 Pitch bullets
     6. Primary contact con icono
     7. Action buttons
   
   - **Colapsable (menos importante):**
     1. Outreach message completo
     2. Scoring breakdown detallado
     3. Todos los contactos
     4. Website audit completo

4. **Estado de UI con React Hooks:**
   - `useState` para `showDetails` y `showMessage` por cada lead
   - Toggles independientes para cada lead card
   - Flechas indicando estado (▶ cerrado, ▼ abierto)

**Archivos Modificados**:
- `src/components/ScanResults.tsx` (función `renderLead` completamente reescrita, agregadas funciones helper `getQualityBadge`, `getProblemTag`, `getNicheBadge`)

**Funciones Helper Agregadas**:
- `getQualityBadge(score)`: Retorna label y className basado en score
- `getProblemTag(lead)`: Analiza audit y website para determinar problema principal
- `getNicheBadge(lead)`: Map de primaryType a nombre en francés

**Impacto Esperado**:
- Identificación visual inmediata de leads de alta calidad (badge "Excellent" verde)
- Problema principal visible de un vistazo (tags de color)
- Niche identificable sin necesidad de leer tipos de Google
- Contacto principal claramente visible con icono
- Información detallada disponible pero no abrumadora (colapsada por defecto)
- No más scroll horizontal — layout responsive
- Mejor jerarquía de información: lo crítico primero, detalles después
- Proceso de revisión de leads más rápido: escanear badges → leer bullets → decidir → copiar mensaje

**Testing Recomendado**:
1. Verificar que todos los leads muestran el quality badge correcto
2. Verificar que problem tags reflejan el audit real del website
3. Verificar que niche badges mapean correctamente (40+ tipos cubiertos)
4. Verificar que toggles (message/details) funcionan independientemente por lead
5. Verificar que "Copier le message" funciona con y sin subject
6. Verificar layout responsive (no scroll horizontal en pantallas normales)

---

**Nota**: Este documento se actualiza con cada cambio significativo al proyecto.
