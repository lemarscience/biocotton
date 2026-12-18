#!/usr/bin/env Rscript
# BioCotton / BioLab — ensayo de bioestimulantes en algodón.
# Rscript BioCotton.R --demo [carpeta_salida]
# Rscript BioCotton.R archivo.csv [carpeta_salida] ["Nombre de la respuesta"]
# Sin paquetes externos. También se puede usar desde R:
# source("BioCotton.R"); analizar_biocotton("archivo.csv", "resultados", "Aérea")
#
# Columnas: Bloque, Suelo/Sustrato, Tratamiento y Unidad_experimental;
# también se acepta Fila o POSICION (p. ej., F6, maceta 6 de la fila F).
# Si hay varias filas por unidad, se exige un identificador por maceta
# (Maceta o POSICION). Si el CSV ya posee una fila por unidad, no hace falta.
# Convertí a CSV las planillas Excel antes de usarlas.
# Unidad experimental = fila entera. Cada maceta es una submuestra.
# El ANOVA supone un bloque completo por cada combinación Suelo x Tratamiento.

clave_bio <- function(x) {
  a <- iconv(trimws(as.character(x)), to = "ASCII//TRANSLIT", sub = "")
  gsub("[^a-z0-9]", "", tolower(a))
}

col_bio <- function(d, nombres, obligatoria = TRUE) {
  k <- clave_bio(names(d))
  for (nom in clave_bio(nombres)) {
    hit <- which(k == nom)
    if (length(hit) > 1L) stop("Nombre de columna ambiguo: ", names(d)[hit[1L]], call. = FALSE)
    if (length(hit)) return(names(d)[hit])
  }
  if (obligatoria) stop("Falta columna. Se admite: ", paste(nombres, collapse = " / "), call. = FALSE)
  NULL
}

csv_bio <- function(archivo) {
  if (!file.exists(archivo)) stop("No se encuentra el CSV: ", archivo, call. = FALSE)
  enc <- "UTF-8-BOM"
  cab <- suppressWarnings(readLines(archivo, n = 1, encoding = "UTF-8", warn = FALSE))
  if (!length(cab)) stop("El CSV está vacío.", call. = FALSE)
  if (!validUTF8(cab)) { enc <- "latin1"; cab <- iconv(cab, "latin1", "UTF-8") }
  # Detecta el separador ignorando los delimitadores dentro de títulos entre comillas.
  linea <- gsub('"([^"]|"")*"', "", cab)
  cantidad <- vapply(c(",", ";", "\t"), function(x) nchar(linea) -
    nchar(gsub(x, "", linea, fixed = TRUE)), integer(1))
  if (!max(cantidad)) stop("No se detectó separador de columnas.", call. = FALSE)
  sep <- c(",", ";", "\t")[which.max(cantidad)]
  utils::read.table(archivo, header = TRUE, sep = sep, quote = "\"",
    colClasses = "character", row.names = NULL, check.names = FALSE,
    fileEncoding = enc, na.strings = c("", "NA", "N/A"), comment.char = "",
    strip.white = TRUE)
}

demo_biocotton <- function() {
  set.seed(2026)
  d <- expand.grid(Bloque = 1:3, Suelo = c("Pobre", "Rico"),
                   Tratamiento = c("Testigo", "BIO1", "BIO2", "BIO3"),
                   KEEP.OUT.ATTRS = FALSE, stringsAsFactors = FALSE)
  d <- d[order(d$Bloque), ]
  d$Fila <- rep(LETTERS[1:8], 3)
  efecto_fila <- rnorm(nrow(d), 0, .4)
  d <- d[rep(seq_len(nrow(d)), each = 10), ]
  d$Maceta <- rep(seq_len(10), 24)
  d$Masa_seca_total_g <- round(5 + as.numeric(d$Suelo == "Rico") +
    rep(efecto_fila, each = 10) + rnorm(nrow(d), 0, .25), 3)
  d
}

analizar_biocotton <- function(archivo, salida = "resultados_biocotton", respuesta = NULL, web = FALSE) {
  demo <- is.character(archivo) && identical(archivo, "--demo")
  d <- if (demo) demo_biocotton() else if (is.data.frame(archivo)) archivo else csv_bio(archivo)
  if (!nrow(d)) stop("No hay observaciones.", call. = FALSE)

  b <- col_bio(d, c("Bloque", "Block"))
  s <- col_bio(d, c("Suelo", "Sustrato", "Tipo de suelo"))
  t <- col_bio(d, c("Tratamiento", "Bioestimulante"))
  u <- col_bio(d, c("Unidad_experimental", "Unidad", "Parcela"), FALSE)
  f <- col_bio(d, c("Fila", "Hilera"), FALSE)
  pos <- col_bio(d, c("Posicion", "Posición"), FALSE)
  mac <- col_bio(d, c("Maceta", "ID Maceta"), FALSE)
  y <- if (is.null(respuesta)) col_bio(d, c("Masa_seca_total_g", "TOTAL PS(g)", "Total", "Biomasa seca total")) else
    col_bio(d, respuesta)

  bloque <- trimws(as.character(d[[b]]))
  usar_etiqueta <- function(v, grupos, nombre) {
    k <- clave_bio(v)
    out <- rep(NA_character_, length(k))
    for (label in names(grupos)) out[k %in% clave_bio(grupos[[label]])] <- label
    if (anyNA(out)) stop(nombre, " no reconocido o vacío: ",
      paste(unique(v[is.na(out)]), collapse = ", "), call. = FALSE)
    out
  }
  if (anyNA(bloque) || any(!nzchar(bloque)))
    stop("Toda observación debe tener bloque.", call. = FALSE)
  suelo <- usar_etiqueta(d[[s]],
      list(Pobre = c("Pobre", "Suelo pobre", "Con arena", "Suelo con arena", "Suelo + arena", "Suelo empobrecido"),
           Rico = c("Rico", "Suelo rico", "Sin arena", "Suelo sin arena", "Suelo puro", "100% suelo")), "Suelo")
  trat <- usar_etiqueta(d[[t]], list(
    Testigo = c("Testigo","Control"),
    "BIO1" = c("BIO1","Stimulate","Stimulate Stoller","Hormonal"),
    "BIO2" = c("BIO2","Trichoderma"),
    "BIO3" = c("BIO3","Raiza","Aminoácidos","Raiza aminoácidos")), "Tratamiento")

  # POSICION F6 indica la fila F dentro del bloque. No se infiere unidad
  # a partir de la respuesta ni a partir del tratamiento.
  if (!is.null(u)) {
    unidad <- toupper(trimws(as.character(d[[u]])))
  } else if (!is.null(f)) {
    unidad <- toupper(trimws(as.character(d[[f]])))
  } else if (!is.null(pos)) {
    p <- toupper(trimws(as.character(d[[pos]])))
    if (anyNA(p) || any(!grepl("^[A-H][ _-]*[0-9]+$", p)))
      stop("POSICION debe tener formato F6 o incluí una columna Fila/Unidad_experimental.", call. = FALSE)
    unidad <- substr(p, 1L, 1L)
  } else stop("Indicá Unidad_experimental, Fila o POSICION.", call. = FALSE)
  if (anyNA(unidad) || any(!nzchar(unidad))) stop("Hay filas sin unidad experimental.", call. = FALSE)

  valor_txt <- trimws(as.character(d[[y]]))
  valor_txt <- sub(",", ".", valor_txt, fixed = TRUE)
  valor_txt[is.na(valor_txt) | valor_txt %in% c("", "NA", "N/A")] <- NA_character_
  valor <- suppressWarnings(as.numeric(valor_txt))
  invalidos <- which(!is.na(valor_txt) & !is.finite(valor))
  if (length(invalidos)) stop("Respuesta no numérica en la columna '", y, "' (fila de datos ",
    invalidos[1L], "). Usá NA para un valor faltante.", call. = FALSE)

  id <- interaction(factor(bloque), factor(unidad), drop = TRUE, lex.order = TRUE)
  if (anyDuplicated(id)) {
    mcol <- if (!is.null(mac)) mac else pos
    if (is.null(mcol)) stop("Una unidad aparece varias veces: agregá Maceta o POSICION para distinguir submuestras.", call. = FALSE)
    m <- trimws(as.character(d[[mcol]]))
    if (anyNA(m) || any(!nzchar(m)) || anyDuplicated(data.frame(id, m)))
      stop("Maceta repetida o faltante dentro de una fila. Usá un único momento de medición por análisis.", call. = FALSE)
  }

  grupos <- split(seq_len(nrow(d)), id)
  filas <- do.call(rbind, lapply(grupos, function(i) {
    if (length(unique(suelo[i])) != 1L || length(unique(trat[i])) != 1L)
      stop("La fila ", unidad[i[1L]], " del bloque ", bloque[i[1L]],
           " tiene más de un suelo o tratamiento. Revisá los identificadores.", call. = FALSE)
    j <- i[1L]
    n <- sum(!is.na(valor[i]))
    data.frame(Bloque = bloque[j], Unidad = unidad[j], Suelo = suelo[j], Tratamiento = trat[j],
      Filas_importadas = length(i), Valores_observados = n,
      Respuesta = if (n) mean(valor[i], na.rm = TRUE) else NA_real_)
  }))
  rownames(filas) <- NULL
  filas$Suelo <- factor(filas$Suelo, levels = c("Pobre","Rico"))
  filas$Tratamiento <- factor(filas$Tratamiento, levels = c("Testigo","BIO1","BIO2","BIO3"))
  filas$Bloque <- factor(filas$Bloque)
  if (!any(is.finite(filas$Respuesta))) stop("La respuesta no tiene valores observados.", call. = FALSE)
  celdas <- expand.grid(Suelo = levels(filas$Suelo), Tratamiento = levels(filas$Tratamiento),
                        KEEP.OUT.ATTRS = FALSE, stringsAsFactors = FALSE)
  medias <- do.call(rbind, lapply(seq_len(nrow(celdas)), function(i) {
    k <- celdas[i, ]
    v <- filas$Respuesta[filas$Suelo == k$Suelo & filas$Tratamiento == k$Tratamiento]
    v <- v[is.finite(v)]
    n <- length(v)
    cbind(k, data.frame(n_unidades = n, media = if (n) mean(v) else NA_real_,
      desvio = if (n > 1L) stats::sd(v) else NA_real_,
      error_estandar = if (n > 1L) stats::sd(v) / sqrt(n) else NA_real_))
  }))
  if (!dir.exists(salida) && !dir.create(salida, recursive = TRUE))
    stop("No se pudo crear la carpeta de salida: ", salida, call. = FALSE)
  destino <- function(p) file.path(salida, p)
  utils::write.csv(filas, destino("unidad_experimental.csv"), row.names = FALSE, na = "")
  utils::write.csv(medias, destino("medias_suelo_tratamiento.csv"), row.names = FALSE, na = "")

  estimables <- filas[is.finite(filas$Respuesta), ]
  conteo <- table(estimables$Bloque, estimables$Suelo, estimables$Tratamiento)
  completo <- nlevels(filas$Bloque) >= 2L && all(conteo == 1L)
  informe <- c(if (demo) "DEMOSTRACIÓN — DATOS SINTÉTICOS, NO USAR COMO RESULTADO DEL ENSAYO.",
    paste("Respuesta:", y),
    "Modelo de bloques completos al azar, factorial suelo × tratamiento.",
    "Unidad experimental: fila dentro de bloque. Las macetas son submuestras.",
    paste("Filas de entrada:", nrow(d), "| Valores faltantes:", sum(is.na(valor))),
    paste("Unidades experimentales:", nrow(filas), "| Con respuesta:", nrow(estimables)),
    "Cada fila entra una sola vez al modelo, independientemente del número de macetas.",
    "Si el archivo ya contiene medias por unidad, los conteos del archivo de salida cuentan registros, no macetas.",
    "Revisá si las ausencias dentro de una fila son sistemáticas; promediar lo observado no elimina ese sesgo.")

  a <- data.frame(Termino = character(), gl = integer(), suma_cuadrados = numeric(),
    media_cuadratica = numeric(), F = numeric(), p = numeric())
  if (completo) {
    mod <- stats::lm(Respuesta ~ Bloque + Suelo * Tratamiento, data = estimables)
    av <- stats::anova(mod)
    a <- data.frame(Termino = rownames(av), gl = av[["Df"]], suma_cuadrados = av[["Sum Sq"]],
      media_cuadratica = av[["Mean Sq"]], F = av[["F value"]], p = av[["Pr(>F)"]])
    r <- stats::residuals(mod)
    sw <- if (length(r) >= 3L && length(r) <= 5000L && stats::sd(r) > 0)
      stats::shapiro.test(r)$p.value else NA_real_
    informe <- c(informe, paste("Shapiro-Wilk (residuos): p =", format.pval(sw)),
      "Verificá QQ, varianza y observaciones en el gráfico de diagnóstico de residuos antes de interpretar p.",
      "Si hay interacción, no interpretes los efectos principales como universales.")
    if (web) grDevices::pdf(destino("residuos_biocotton.pdf"), width = 10, height = 4.5) else
      grDevices::png(destino("residuos_biocotton.png"), width = 1250, height = 550, res = 120)
    graphics::par(mfrow = c(1, 2))
    graphics::plot(stats::fitted(mod), r, xlab = "Ajustado", ylab = "Residuo", main = "Residuo vs. ajustado", pch = 19)
    graphics::abline(h = 0, lty = 2)
    stats::qqnorm(r, main = "Cuantiles normales de residuos", pch = 19)
    stats::qqline(r, lty = 2)
    invisible(grDevices::dev.off())
  } else {
    informe <- c(informe, "ANOVA no calculado: se necesita al menos dos bloques y exactamente una fila con respuesta por combinación de suelo y tratamiento dentro de cada bloque.")
    warning("Diseño incompleto o no balanceado: se exportó el resumen, no se ajustó el ANOVA.", call. = FALSE)
  }
  utils::write.csv(a, destino("anova_biocotton.csv"), row.names = FALSE, na = "")

  # Medias descriptivas; los segmentos indican un error estándar entre filas.
  if (web) svg_medias_bio(medias, destino("medias_biocotton.svg")) else {
  grDevices::png(destino("medias_biocotton.png"), width = 1250, height = 720, res = 130)
  grDevices::dev.control(displaylist = "enable")
  lim <- range(c(medias$media, medias$media - medias$error_estandar,
                 medias$media + medias$error_estandar), finite = TRUE)
  if (diff(lim) == 0) lim <- lim + c(-.5,.5)
  graphics::plot(x = c(.6, 4.4), y = lim, type = "n", xaxt = "n",
    xlab = "Tratamiento", ylab = y, main = if (demo) "BioCotton | Demostración" else "BioCotton | Media por tratamiento y suelo")
  graphics::axis(1, 1:4, c("Testigo", "BIO1", "BIO2", "BIO3"))
  for (j in 1:2) {
    cc <- c("#95653B", "#33834D")[j]
    dd <- medias[medias$Suelo == c("Pobre", "Rico")[j], ]
    x <- seq_len(nrow(dd)) + c(-.10,.10)[j]
    graphics::lines(x, dd$media, type = "b", col = cc, lwd = 2, pch = 19)
    ok <- is.finite(dd$error_estandar) & dd$error_estandar > 0
    if (any(ok)) graphics::arrows(x[ok], dd$media[ok] - dd$error_estandar[ok],
      x[ok], dd$media[ok] + dd$error_estandar[ok], code = 3, angle = 90, length = .045, col = cc)
  }
  graphics::legend("topleft", c("Pobre (con arena)", "Rico"), col = c("#95653B", "#33834D"),
    pch = 19, lty = 1, bty = "n")
  invisible(grDevices::dev.off())
  }
  writeLines(enc2utf8(informe), destino("informe_biocotton.txt"), useBytes = TRUE)
  message("BioCotton: ", nrow(estimables), " unidades analizadas. Resultados: ", normalizePath(salida))
  invisible(list(unidades = filas, medias = medias, anova = a, informe = informe))
}

# Gráfico SVG del mismo resumen de R; no depende de Cairo en WebAssembly.
svg_medias_bio <- function(medias, archivo) {
  rango <- range(c(medias$media, medias$media-medias$error_estandar,
                  medias$media+medias$error_estandar), finite=TRUE)
  if (diff(rango)==0) rango <- rango+c(-0.5,0.5)
  ticks <- pretty(rango, n=4)
  y <- function(v) 295 - 220*(v-min(ticks))/diff(range(ticks))
  linea <- function(x1,y1,x2,y2,c) sprintf('<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="%s"/>',x1,y1,x2,y2,c)
  texto <- function(x,y,t) sprintf('<text x="%.2f" y="%.2f" text-anchor="middle">%s</text>',x,y,t)
  contenidos <- c('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 355" role="img" aria-label="Medias por suelo y tratamiento">',
   '<rect width="660" height="355" fill="white"/>',
   '<g fill="#23362f" font-family="system-ui,sans-serif" font-size="14">',
   texto(360,28,"Media y error estándar entre filas experimentales"),
   linea(66,295,630,295,"#64756b"), linea(66,75,66,295,"#64756b"))
  for (v in ticks) contenidos <- c(contenidos,linea(66,y(v),630,y(v),"#e1e8e3"),texto(35,y(v)+4,format(v,trim=TRUE)))
  xx <- c(127,276,425,574)
  for (j in 1:4) contenidos <- c(contenidos,texto(xx[j],320,c("Testigo","BIO1","BIO2","BIO3")[j]))
  for (j in 1:2) {
    d <- medias[medias$Suelo==c("Pobre","Rico")[j],]
    c <- c("#95653B","#33834D")[j]
    x <- xx+c(-14,14)[j]
    for (k in seq_along(x)) if (is.finite(d$media[k])) {
      if (is.finite(d$error_estandar[k]) && d$error_estandar[k]>0) {
        lo <- y(d$media[k]-d$error_estandar[k]); hi <- y(d$media[k]+d$error_estandar[k])
        contenidos <- c(contenidos,linea(x[k],lo,x[k],hi,c),linea(x[k]-4,lo,x[k]+4,lo,c),linea(x[k]-4,hi,x[k]+4,hi,c))
      }
      contenidos <- c(contenidos,sprintf('<circle cx="%.2f" cy="%.2f" r="5" fill="%s"/>',x[k],y(d$media[k]),c))
    }
    lx <- c(240,435)[j]
    contenidos <- c(contenidos,sprintf('<circle cx="%d" cy="52" r="5" fill="%s"/>',lx,c),texto(lx+75,57,c("Pobre (con arena)","Rico")[j]))
  }
  writeLines(enc2utf8(c(contenidos,"</g></svg>")),archivo,useBytes=TRUE)
}

if (sys.nframe() == 0L) {
  args <- commandArgs(trailingOnly = TRUE)
  if (!length(args) || args[1L] %in% c("--help", "-h")) {
    cat("Uso: Rscript BioCotton.R archivo.csv [carpeta_salida] [columna_respuesta]\n",
        "     Rscript BioCotton.R --demo [carpeta_salida]\n", sep = "")
  } else if (length(args) > 3L) {
    stop("Hay demasiados argumentos; consultá --help.", call. = FALSE)
  } else {
    analizar_biocotton(args[1L], if (length(args) >= 2L) args[2L] else
      if (identical(args[1L], "--demo")) "demo_biocotton" else "resultados_biocotton",
      if (length(args) == 3L) args[3L] else NULL)
  }
}
