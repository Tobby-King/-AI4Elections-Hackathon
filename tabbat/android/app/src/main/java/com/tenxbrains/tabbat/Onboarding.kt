package com.tenxbrains.tabbat

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private class IntroPage(val image: Int, val title: String, val body: String, val credit: String)

/** Same words as the iPhone app (ios/Tabbat/Onboarding.swift). */
private val introPages = listOf(
    IntroPage(R.drawable.onboard_1, "Check before you forward",
        "Fake election notices spread fast. Paste any message, and Tabbat tells you whether it really came from the body it names.",
        OnboardingCredits.ONE),
    IntroPage(R.drawable.onboard_2, "Only a signature says official",
        "Official bodies sign their notices. Your phone checks every signature itself, so nobody can fake an “Official” answer.",
        OnboardingCredits.TWO),
    IntroPage(R.drawable.onboard_3, "Not sure? A person checks",
        "If Tabbat can’t prove a message, trained fact-checkers review it. You get a ticket to follow, and Tabbat never guesses.",
        OnboardingCredits.THREE),
)

/** Three pages shown on first launch. Settings can show them again. */
@OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
@Composable
fun Onboarding(done: () -> Unit) {
    val c = TabbatTheme.colors
    val pager = rememberPagerState { introPages.size }
    val scope = rememberCoroutineScope()
    val last = pager.currentPage == introPages.lastIndex

    Column(Modifier.fillMaxSize().background(c.bg).safeDrawingPadding().semantics { testTagsAsResourceId = true }) {
        Box(Modifier.weight(1f)) {
            HorizontalPager(pager, Modifier.fillMaxSize()) { i -> IntroCard(introPages[i]) }
            if (!last) TextButton(
                onClick = done,
                modifier = Modifier.align(Alignment.TopEnd).padding(top = 16.dp, end = 30.dp).background(Color.Black.copy(alpha = 0.35f), CircleShape).testTag("onboard-skip"),
            ) { Text("Skip", color = Color.White, fontWeight = FontWeight.SemiBold) }
        }
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            // Progress as three pills: the current one is long and lime.
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.semantics { contentDescription = "Page ${pager.currentPage + 1} of ${introPages.size}" },
            ) {
                introPages.indices.forEach { i ->
                    val w by animateDpAsState(if (i == pager.currentPage) 32.dp else 10.dp, label = "pill")
                    Box(Modifier.width(w).height(10.dp).clip(CircleShape).background(if (i == pager.currentPage) c.lime else c.ink2.copy(alpha = 0.3f)))
                }
            }
            LimeButton(if (last) "Get started" else "Next", onClick = {
                if (last) done() else scope.launch { pager.animateScrollToPage(pager.currentPage + 1) }
            }, modifier = Modifier.fillMaxWidth().testTag("onboard-next"))
            DemoNotice()
        }
    }
}

@Composable
private fun IntroCard(p: IntroPage) {
    val c = TabbatTheme.colors
    Column(Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(28.dp))) {
            Image(painterResource(p.image), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            if (p.credit.isNotEmpty()) Text(
                p.credit, color = Color.White.copy(alpha = 0.9f), fontSize = 11.sp,
                modifier = Modifier.align(Alignment.BottomStart).padding(10.dp).background(Color.Black.copy(alpha = 0.45f), CircleShape).padding(horizontal = 8.dp, vertical = 4.dp),
            )
        }
        Text(p.title, color = c.ink, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
        Text(p.body, color = c.ink2, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Normal)
    }
}
