<script setup lang="ts">
import { groups } from "../src/pages";

const [start, using, help] = groups;
</script>

<template>
  <p>
    New to Madoyomi? Follow <Ui>Get started</Ui> in order: each page builds on the one before, from
    installing the app to your first title. The other pages are there when you need them.
  </p>
  <Heading id="get-started">Get started</Heading>
  <ul class="cards">
    <li v-for="(p, i) in start!.pages" :key="p.path">
      <RouterLink :to="p.path">
        <strong>{{ i + 1 }}. {{ p.title }}</strong>
        <span>{{ p.description }}</span>
      </RouterLink>
    </li>
  </ul>
  <Heading id="using-madoyomi">Using Madoyomi</Heading>
  <ul class="cards">
    <li v-for="p in using!.pages" :key="p.path">
      <RouterLink :to="p.path">
        <strong>{{ p.title }}</strong>
        <span>{{ p.description }}</span>
      </RouterLink>
    </li>
  </ul>
  <Heading id="help">Help</Heading>
  <ul class="cards">
    <li v-for="p in help!.pages" :key="p.path">
      <RouterLink :to="p.path">
        <strong>{{ p.title }}</strong>
        <span>{{ p.description }}</span>
      </RouterLink>
    </li>
  </ul>
</template>
