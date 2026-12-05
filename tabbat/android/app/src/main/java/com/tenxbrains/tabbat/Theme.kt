package com.tenxbrains.tabbat

import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/** Same values as src/app/globals.css and ios/Shared/Theme.swift. */
@Immutable
data class TabbatColors(
    val bg: Color, val tile: Color, val tile2: Color, val ink: Color, val ink2: Color,
    val brand: Color, val warn: Color, val bad: Color, val indigo2: Color, val lime: Color, val onLime: Color,
) {
    companion object {
        val light = TabbatColors(
            bg = Color(0xFFF3F3EE), tile = Color(0xFFFFFFFF), tile2 = Color(0xFFF0F0EA), ink = Color(0xFF0A0A0B), ink2 = Color(0xFF4A4A50),
            brand = Color(0xFF4E6E00), warn = Color(0xFF92400E), bad = Color(0xFFA8142E), indigo2 = Color(0xFF4C3DB3), lime = Color(0xFFC6FF3D), onLime = Color(0xFF0B0F00),
        )
        val dark = TabbatColors(
            bg = Color(0xFF0A0A0B), tile = Color(0xFF131315), tile2 = Color(0xFF1D1D21), ink = Color(0xFFF4F4F2), ink2 = Color(0xFFA8A8AD),
            brand = Color(0xFFC6FF3D), warn = Color(0xFFFFC266), bad = Color(0xFFFF8F8F), indigo2 = Color(0xFFC4BAFF), lime = Color(0xFFC6FF3D), onLime = Color(0xFF0B0F00),
        )
    }
}

val LocalTabbatColors = staticCompositionLocalOf { TabbatColors.light }

object TabbatTheme {
    val colors: TabbatColors @Composable @ReadOnlyComposable get() = LocalTabbatColors.current
}

@Composable
fun TabbatTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val c = if (dark) TabbatColors.dark else TabbatColors.light
    val scheme = if (dark) darkColorScheme(
        primary = c.brand, onPrimary = c.onLime, background = c.bg, onBackground = c.ink, surface = c.bg, onSurface = c.ink,
        onSurfaceVariant = c.ink2, surfaceContainer = c.tile, surfaceContainerHigh = c.tile2, secondaryContainer = c.tile2,
        onSecondaryContainer = c.ink, error = c.bad, outline = c.ink2,
    ) else lightColorScheme(
        primary = c.brand, onPrimary = Color.White, background = c.bg, onBackground = c.ink, surface = c.bg, onSurface = c.ink,
        onSurfaceVariant = c.ink2, surfaceContainer = c.tile, surfaceContainerHigh = c.tile2, secondaryContainer = c.tile2,
        onSecondaryContainer = c.ink, error = c.bad, outline = c.ink2,
    )
    CompositionLocalProvider(LocalTabbatColors provides c) {
        MaterialTheme(colorScheme = scheme, content = content)
    }
}

/** A white (or dark) card, like the tiles on the website. */
@Composable
fun Modifier.tile(): Modifier =
    fillMaxWidth().background(TabbatTheme.colors.tile, RoundedCornerShape(22.dp)).padding(18.dp)

/** A box inside a tile. */
@Composable
fun Modifier.inset(): Modifier =
    fillMaxWidth().background(TabbatTheme.colors.tile2, RoundedCornerShape(14.dp)).padding(14.dp)

@Composable
fun LimeButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false) {
    val c = TabbatTheme.colors
    Button(
        onClick = onClick,
        enabled = enabled && !busy,
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(containerColor = c.lime, contentColor = c.onLime, disabledContainerColor = c.tile2, disabledContentColor = c.ink2),
        modifier = modifier.fillMaxWidth().heightIn(min = 50.dp),
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(20.dp).semantics { contentDescription = "Working" },
                color = LocalContentColor.current, strokeWidth = 2.dp,
            )
        } else {
            Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun DemoNotice() {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Outlined.Info, contentDescription = null, tint = TabbatTheme.colors.ink2, modifier = Modifier.size(16.dp))
        Text("Demo with invented data. Not an INEC service.", style = MaterialTheme.typography.bodySmall, color = TabbatTheme.colors.ink2)
    }
}
