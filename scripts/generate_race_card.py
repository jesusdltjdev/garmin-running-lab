import os
from PIL import Image, ImageDraw, ImageFont

def create_race_card(output_paths):
    # Dimensions
    W, H = 1400, 1850
    
    # Colors
    c_bg = (11, 13, 19)
    c_card = (19, 23, 34)
    c_card_border = (36, 42, 60)
    c_row_alt = (24, 29, 43)
    c_accent_green = (16, 185, 129)
    c_accent_blue = (59, 130, 246)
    c_accent_orange = (245, 158, 11)
    c_accent_purple = (168, 85, 247)
    c_accent_red = (239, 68, 68)
    c_text_white = (248, 250, 252)
    c_text_gray = (148, 163, 184)
    c_text_muted = (100, 116, 139)
    
    img = Image.new('RGB', (W, H), color=c_bg)
    draw = ImageDraw.Draw(img)
    
    # Fonts
    f_title = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 38)
    f_sub = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 20)
    f_kpi_val = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 28)
    f_kpi_lbl = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 13)
    f_phase_t = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 16)
    f_phase_s = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 14)
    f_th = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 16)
    f_km = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 22)
    f_td = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 17)
    f_td_b = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 18)
    f_td_mono = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 19)
    f_foot_t = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 16)
    f_foot_p = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 15)
    f_brand = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 14)
    
    # Outer Container
    draw.rounded_rectangle([40, 40, W-40, H-40], radius=24, fill=c_card, outline=c_card_border, width=2)
    
    # Header Pill
    draw.rounded_rectangle([70, 70, 360, 102], radius=16, fill=(30, 41, 59), outline=c_accent_green, width=1)
    draw.text((85, 76), "⚡ CORTEX RUN · GARMIN RUNNING LAB", font=f_brand, fill=c_accent_green)
    
    # Header Title & Subtitle
    draw.text((70, 120), "ESTRATEGIA 10K UGR GRANADA · SUB-48'", font=f_title, fill=c_text_white)
    draw.text((70, 175), "Pacing Fisiológico & Desnivel ±118m (Subida concentrada en Km 1-2)", font=f_sub, fill=c_text_gray)
    
    # KPI Grid (4 cards)
    kpis = [
        ("TIEMPO OBJETIVO", "48:04", "Ritmo medio 4:48/km", c_accent_green),
        ("UMBRAL LACTATO", "178 bpm", "LTHR verificado", c_accent_orange),
        ("POTENCIA CRÍTICA", "352 W", "rFTP atleta (70.9 kg)", c_accent_blue),
        ("CAPACIDAD D'", "178 m", "Tanque anaeróbico", c_accent_purple)
    ]
    
    kpi_w = (W - 140 - 30) // 4
    for i, (lbl, val, sub, col) in enumerate(kpis):
        x1 = 70 + i * (kpi_w + 10)
        y1 = 225
        x2 = x1 + kpi_w
        y2 = y1 + 90
        draw.rounded_rectangle([x1, y1, x2, y2], radius=14, fill=c_bg, outline=c_card_border, width=1)
        # Top color line
        draw.rounded_rectangle([x1+10, y1+4, x2-10, y1+7], radius=2, fill=col)
        draw.text((x1 + 16, y1 + 16), lbl, font=f_kpi_lbl, fill=c_text_muted)
        draw.text((x1 + 16, y1 + 36), val, font=f_kpi_val, fill=c_text_white)
        draw.text((x1 + 16, y1 + 68), sub, font=f_phase_s, fill=col)
        
    # Phase Progression Bar
    phases = [
        ("FASE 1 · KM 1-2", "SUBIDA CARTUJA", "Control vatios (Max 340W)", c_accent_orange),
        ("FASE 2 · KM 3-4", "BAJADA ELVIRA", "Vuelo libre / Cadencia 178", c_accent_green),
        ("FASE 3 · KM 5-8", "LLANO CENTRO", "Crucero rFTP (4:42/km)", c_accent_blue),
        ("FASE 4 · KM 9-10", "REPECHO FINAL", "Vaciado D' / Sprint Meta", c_accent_purple)
    ]
    ph_w = (W - 140 - 30) // 4
    for i, (p_tag, p_name, p_sub, col) in enumerate(phases):
        x1 = 70 + i * (ph_w + 10)
        y1 = 335
        x2 = x1 + ph_w
        y2 = y1 + 75
        draw.rounded_rectangle([x1, y1, x2, y2], radius=12, fill=(24, 28, 40), outline=c_card_border, width=1)
        draw.rounded_rectangle([x1, y1, x1+6, y2], radius=3, fill=col)
        draw.text((x1 + 16, y1 + 12), p_tag, font=f_kpi_lbl, fill=col)
        draw.text((x1 + 16, y1 + 28), p_name, font=f_phase_t, fill=c_text_white)
        draw.text((x1 + 16, y1 + 48), p_sub, font=f_phase_s, fill=c_text_gray)

    # Table Layout
    table_y = 430
    th_h = 42
    cols = [
        ("KM", 70, 75),
        ("TRAMO / TOPOGRAFÍA", 155, 360),
        ("RITMO", 525, 115),
        ("POTENCIA", 650, 125),
        ("FC META", 785, 130),
        ("CRONO", 925, 105),
        ("CONSIGNA TÁCTICA", 1040, 290)
    ]
    
    # Table Header Background
    draw.rounded_rectangle([70, table_y, W-70, table_y + th_h], radius=8, fill=(30, 36, 52))
    for name, cx, cw in cols:
        draw.text((cx + 10, table_y + 11), name, font=f_th, fill=c_text_white)
        
    rows = [
        ("1", "Salida Fuentenueva / Severo Ochoa (+35m)", "5:35 /km", "335-340 W", "165-172 bpm", "05:35", "Autocontrol. No te ciegues en la salida.", c_accent_orange),
        ("2", "Subida dura Cartuja / Parrados (+45m)", "5:45 /km", "335-340 W", "< 176 bpm", "11:20", "Techo 340W. Pasar en 11:20 es clave.", c_accent_orange),
        ("3", "Bajada Real de Cartuja / Triunfo (-40m)", "4:15 /km", "275-290 W", "170-173 bpm", "15:35", "Cadencia 178 spm. Cero talonar.", c_accent_green),
        ("4", "Bajada Elvira / Reyes Católicos (-35m)", "4:20 /km", "290-310 W", "172-175 bpm", "19:55", "Vuelo libre. Recuperas tiempo sin gastar gas.", c_accent_green),
        ("5", "Llano Paseo de la Bomba / Salón (0m)", "4:42 /km", "340-345 W", "175-177 bpm", "24:37", "Paso ecuador. Fija ritmo crucero constante.", c_accent_blue),
        ("6", "Llano Acera del Darro (0m)", "4:42 /km", "340-345 W", "176-178 bpm", "29:19", "Zancada compacta. Rozando umbral LTHR.", c_accent_blue),
        ("7", "Callejeo Recogidas / Tablas (0m)", "4:45 /km", "340-348 W", "177-179 bpm", "34:04", "Precaución en giros 90°. Mantén inercia.", c_accent_blue),
        ("8", "Llano San Jerónimo / San Juan Dios (0m)", "4:42 /km", "345-350 W", "178-180 bpm", "38:46", "Foco mental estricto. Piernas al umbral.", c_accent_blue),
        ("9", "Falso llano Canasteros / Severo Ochoa (+20m)", "4:48 /km", "355-365 W", "181-184 bpm", "43:34", "Toca sufrir. Entrada en Z5 permitida.", c_accent_purple),
        ("10", "Recta final Gonzalo Gallas / Ossorio (+10m)", "4:30 /km", "380-410 W", "> 185 bpm", "48:04", "Vaciado total de D'. Sprint a meta.", c_accent_red)
    ]
    
    row_y = table_y + th_h + 6
    row_h = 76
    
    for idx, (km, tramo, ritmo, pwr, hr, crono, tip, col) in enumerate(rows):
        bg = c_row_alt if idx % 2 == 1 else c_card
        draw.rounded_rectangle([70, row_y, W-70, row_y + row_h], radius=8, fill=bg, outline=(28, 33, 48), width=1)
        
        # Color accent strip on left of row
        draw.rounded_rectangle([70, row_y, 76, row_y + row_h], radius=3, fill=col)
        
        # KM Badge
        draw.rounded_rectangle([86, row_y + 18, 128, row_y + 58], radius=8, fill=(15, 23, 42), outline=col, width=1)
        # Center text inside badge
        draw.text((98 if len(km)==1 else 92, row_y + 24), km, font=f_km, fill=c_text_white)
        
        # Data columns
        draw.text((165, row_y + 26), tramo, font=f_td, fill=c_text_white)
        draw.text((535, row_y + 26), ritmo, font=f_td_b, fill=c_accent_green if "4:" in ritmo and float(ritmo.split(':')[1][:2])<30 else c_text_white)
        draw.text((660, row_y + 26), pwr, font=f_td_mono, fill=c_accent_orange if "335" in pwr or "380" in pwr else c_text_gray)
        draw.text((795, row_y + 26), hr, font=f_td, fill=c_accent_red if "> 185" in hr or "181" in hr else c_text_gray)
        draw.text((935, row_y + 26), crono, font=f_td_mono, fill=c_accent_green if idx==9 else c_text_white)
        draw.text((1050, row_y + 27), tip, font=f_td, fill=c_text_muted)
        
        row_y += row_h + 5
        
    # Golden Rules Footer Box
    f_y = row_y + 15
    f_h = 240
    draw.rounded_rectangle([70, f_y, W-70, f_y + f_h], radius=16, fill=(15, 18, 26), outline=c_card_border, width=1)
    
    # Col 1: Regla Subida
    draw.rounded_rectangle([95, f_y + 20, 102, f_y + 90], radius=3, fill=c_accent_orange)
    draw.text((115, f_y + 20), "⚠️ REGLA DE ORO EN SUBIDA (KM 1-2):", font=f_foot_t, fill=c_accent_orange)
    t1 = "Techo estricto de 340 W y FC < 176 bpm. Si pasas el km 2 en menos de 10:45 min quemarás tu D' anaeróbico\ny colapsarás por saturación de lactato en la calle Recogidas (km 7), repitiendo el parón de ayer."
    draw.multiline_text((115, f_y + 46), t1, font=f_foot_p, fill=c_text_gray, spacing=6)
    
    # Col 2: Regla Bajada
    draw.rounded_rectangle([95, f_y + 125, 102, f_y + 195], radius=3, fill=c_accent_green)
    draw.text((115, f_y + 125), "⚡ REGLA DE ORO EN BAJADA (KM 3-4):", font=f_foot_t, fill=c_accent_green)
    t2 = "Aprovecha la gravedad aumentando la cadencia a 178-182 spm. Prohibido talonar fuerte para frenar:\ndeja rodar el cuerpo relajado a 4:15/km con solo 280 W, reservando los cuádriceps para el llano."
    draw.multiline_text((115, f_y + 151), t2, font=f_foot_p, fill=c_text_gray, spacing=6)
    
    # Bottom Tag
    draw.text((70, H - 75), "GARMIN FORERUNNER 265 · CALIBRADO PARA ATLETA (70.9 KG · LTHR 178 BPM · rFTP 352 W) · CORTEX RUN v2.5", font=f_brand, fill=c_text_muted)

    # Save to all requested paths
    for p in output_paths:
        os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
        img.save(p, quality=95)
        print(f"Saved: {p}")

if __name__ == '__main__':
    paths = [
        r"g:\Mi unidad\Correr\estrategia_10k_ugr_granada.png",
        r"C:\Users\Jesus\.gemini\antigravity\brain\5322ad3c-6af2-4fbf-a7fd-fda4c2345840\estrategia_10k_ugr_granada.png"
    ]
    create_race_card(paths)
