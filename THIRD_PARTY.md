# Third-party code and components

Madoyomi is licensed under [MPL-2.0](LICENSE). It includes or depends on the third-party code below. The short attribution summary is in [`NOTICE`](NOTICE).

## Code in this repository

These are source files copied or forked into the tree. Each keeps its original license header.

| Component | License | Where | Upstream |
|---|---|---|---|
| Suwayomi-Server | MPL-2.0 | `server/` (all modules); per-file headers kept | [Suwayomi/Suwayomi-Server](https://github.com/Suwayomi/Suwayomi-Server) @ `7b061be`; changes listed in [server/UPSTREAM.md](server/UPSTREAM.md) |
| Tachiyomi / Mihon source API and helpers (`eu.kanade.tachiyomi.*`) | Apache-2.0 | `server/ext-host` (`network`, `util`), `server/ext-manga` (`source`), `server/core` (`App*`, `source.local`) | [mihonapp/mihon](https://github.com/mihonapp/mihon), via Suwayomi-Server. License text: `server/*/src/main/kotlin/eu/kanade/tachiyomi/LICENSE` |
| Aniyomi source API (`eu.kanade.tachiyomi.animesource.*`, `mihon.core.common.extensions`) | Apache-2.0 | `server/ext-anime` | [aniyomiorg/aniyomi](https://github.com/aniyomiorg/aniyomi) @ `9741444`; changes in [server/ext-anime/NOTICE.md](server/ext-anime/NOTICE.md) |
| `RxCoroutineBridge` | MPL-2.0 header (Suwayomi); the code comes from TachiyomiSY (Apache-2.0) | `server/ext-host/.../suwayomi/tachidesk/manga/impl/util/lang/RxCoroutineBridge.kt` | [jobobby04/TachiyomiSY](https://github.com/jobobby04/TachiyomiSY), via Suwayomi-Server |

## Notable libraries

These are dependencies, not copied code. Gradle resolves them and bundles them into the server jar.

| Library | License | Used for |
|---|---|---|
| [apksig](https://android.googlesource.com/platform/tools/apksig/) (`com.android.tools.build:apksig`) | Apache-2.0 | APK signature verification for extension trust (`server/ext-host`, `madoyomi.exthost.ApkInspector`) |
| [dex2jar](https://github.com/ThexXTURBOXx/dex2jar) | Apache-2.0 | Converting extension APKs to JVM bytecode |
| [OkHttp](https://github.com/square/okhttp) | Apache-2.0 | HTTP client that extensions expect |
| [NanoHTTPD](https://github.com/NanoHttpd/nanohttpd) 2.3.1 | BSD-3-Clause | `animesource.model.HttpServer` in `server/ext-anime` |

The full dependency set is in `server/gradle/libs.versions.toml` and the module `build.gradle.kts` files. Run `.\gradlew.bat :api:dependencies --configuration runtimeClasspath` in `server/` for the resolved tree. The licenses of the bundled jars are inside them (`META-INF/`).

The Tauri app's Rust and npm dependencies are listed in `app/src-tauri/Cargo.lock` and `app/pnpm-lock.yaml`.

## Bundled with release builds

Release builds (`tools/build-release.ps1`) bundle these programs and the runtime beside the app; the installers put them in the install folder. They are not in git: `tools/fetch-binaries.ps1` downloads the versions pinned in [`tools/binaries.json`](tools/binaries.json) and checks their SHA-256, and `tools/jlink.ps1` links the runtime from the JDK. Each runs as a separate program (mpv, ffmpeg, yt-dlp) or is the JVM the backend runs on; Madoyomi starts them and talks to them over pipes and the command line, and links none of them.

Every bundled program carries its license texts in its own folder, pinned by SHA-256 in `binaries.json` like the programs. Madoyomi's own `LICENSE`, `NOTICE` and this file are at the top of the install folder.

| Component | Version | License | License texts in the install folder | Source |
|---|---|---|---|---|
| Java runtime (jlink of Eclipse Temurin JDK 21) | 21.0.13+9, 22 modules | GPL-2.0 with the Classpath Exception | `jre/legal/<module>/` (each module's `LICENSE`, `ASSEMBLY_EXCEPTION`, `ADDITIONAL_LICENSE_INFO` and third-party notices), `jre/release` | [adoptium/temurin21-binaries](https://github.com/adoptium/temurin21-binaries) `jdk-21.0.13+9`, [openjdk/jdk21u](https://github.com/openjdk/jdk21u) |
| [mpv](https://mpv.io) (the mpv project's own Windows build, `x86_64-w64-mingw32-full`, built 2026-11-05 from the v0.42.0 tag) | 0.42.0 | GPL-3.0-or-later as built: mpv is GPL-2.0-or-later, and this build links FFmpeg with `--enable-gpl --enable-version3` | `mpv/Copyright`, `mpv/LICENSE.GPL`, `mpv/LICENSE.LGPL`, `mpv/licenses/GPL-3.0.txt`; its libraries' in `mpv/licenses/` (below) | [mpv-player/mpv v0.42.0](https://github.com/mpv-player/mpv/tree/v0.42.0); how the build was made: [`ci/build-mingw64-full.sh`](https://github.com/mpv-player/mpv/blob/v0.42.0/ci/build-mingw64-full.sh) and [`.github/workflows/build.yml`](https://github.com/mpv-player/mpv/blob/v0.42.0/.github/workflows/build.yml) at the tag |
| [FFmpeg](https://ffmpeg.org) (gyan.dev's essentials build, `ffmpeg.exe` only) | 9.0.2 | GPL-3.0-or-later (built with `--enable-gpl --enable-version3`) | `ffmpeg/LICENSE` (the build's GPL-3.0 text), `ffmpeg/README.txt` (the build's configuration and every library in it, with versions) | [FFmpeg n9.0.2](https://github.com/FFmpeg/FFmpeg/tree/n9.0.2); the libraries' versions in the build's `README.txt`; the build: [gyan.dev](https://www.gyan.dev/ffmpeg/builds/), [GyanD/codexffmpeg 9.0.2](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.2) |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) (`yt-dlp.exe`) | 2026.10.26 | Unlicense; the PyInstaller exe bundles Python (PSF-2.0) and other libraries | `yt-dlp/LICENSE`, `yt-dlp/THIRD_PARTY_LICENSES.txt` (what the exe bundles) | [yt-dlp 2026.10.26](https://github.com/yt-dlp/yt-dlp/tree/2026.10.26) |

### The libraries inside mpv's build

mpv's Windows build is one `mpv.exe` with its libraries linked into it. Its build script compiles FFmpeg, LuaJIT, libsixel, libarchive, uchardet, subrandr and mpv itself on the build day, on top of [BtbN's FFmpeg-Builds image](https://github.com/BtbN/FFmpeg-Builds/tree/5ece62897c650b863c1ddda7b6964845344aef2d) (`win64-gpl`), which brings the other libraries at the commits its scripts pin. The versions below are the commits those scripts pinned when the image was made (2026-10-31), or what the build reports (`mpv --version`). The license texts are in `mpv/licenses/` (`../LICENSE.GPL` and `../LICENSE.LGPL` are at the top of `mpv/`).

| Library | Version in the build | License | License text | Source |
|---|---|---|---|---|
| FFmpeg | `baa68e6` of 2026-11-04 (libavcodec 63.26.100) | GPL-3.0-or-later (built with `--enable-gpl --enable-version3`) | `FFmpeg-LICENSE.md`, `GPL-3.0.txt` | [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg) at `baa68e6` |
| AOM | `9ace39e` | BSD-2-Clause | `AOM.txt` | [aomedia.googlesource.com/aom](https://aomedia.googlesource.com/aom) |
| aribb24 | `5e9be27` | LGPL-3.0 | `LGPL-3.0.txt` | [github.com/nkoriyama/aribb24](https://github.com/nkoriyama/aribb24) |
| Brotli | `2e2bcf1` | MIT | `Brotli.txt` | [github.com/google/brotli](https://github.com/google/brotli) |
| Chromaprint | `3b38c10` | MIT and LGPL-2.1 | `Chromaprint.txt`, `KissFFT.txt` | [github.com/acoustid/chromaprint](https://github.com/acoustid/chromaprint) |
| curl (libcurl) | `bc677a8` | curl | `curl.txt` | [github.com/curl/curl](https://github.com/curl/curl) |
| dav1d | `b8b2d72` | BSD-2-Clause | `dav1d.txt` | [code.videolan.org/videolan/dav1d](https://code.videolan.org/videolan/dav1d) |
| davs2 | `b41cf11` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/pkuvcl/davs2](https://github.com/pkuvcl/davs2) |
| FFTW | `a7b679c` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/FFTW/fftw3](https://github.com/FFTW/fftw3) |
| Fontconfig | `b25ffea` | MIT (HPND) | `Fontconfig.txt` | [gitlab.freedesktop.org/fontconfig/fontconfig](https://gitlab.freedesktop.org/fontconfig/fontconfig) |
| FreeType | `4ba7c3d` | FTL or GPL-2.0 | `FreeType.txt`, `FreeType-FTL.txt` | [gitlab.freedesktop.org/freetype/freetype](https://gitlab.freedesktop.org/freetype/freetype) |
| FriBidi | `d2f3e1f` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [github.com/fribidi/fribidi](https://github.com/fribidi/fribidi) |
| Game Music Emu | `f68963b` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [github.com/libgme/game-music-emu](https://github.com/libgme/game-music-emu) |
| GMP | `5c3e9a9` | LGPL-3.0-or-later or GPL-2.0-or-later | `LGPL-3.0.txt` | [github.com/BtbN/gmplib](https://github.com/BtbN/gmplib) |
| HarfBuzz | `75d8ac5` | MIT-Modern-Variant | `HarfBuzz.txt` | [github.com/harfbuzz/harfbuzz](https://github.com/harfbuzz/harfbuzz) |
| Intel VPL | `674d015` | MIT | `Intel-VPL.txt` | [github.com/intel/libvpl](https://github.com/intel/libvpl) |
| Kvazaar | `1f11f9a` | BSD-3-Clause | `Kvazaar.txt` | [github.com/ultravideo/kvazaar](https://github.com/ultravideo/kvazaar) |
| LAME | r7113 | LGPL-2.0-or-later | `../LICENSE.LGPL` | [svn.code.sf.net/p/lame/svn/trunk/lame](https://svn.code.sf.net/p/lame/svn/trunk/lame) |
| LCEVCdec | `741fb7c` | BSD-3-Clause-Clear | `LCEVCdec.txt` | [github.com/v-novaltd/LCEVCdec](https://github.com/v-novaltd/LCEVCdec) |
| libarchive | git snapshot of 2026-11-04 | BSD-2-Clause | `libarchive.txt` | [github.com/libarchive/libarchive](https://github.com/libarchive/libarchive) |
| libaribcaption | `37dde0f` | MIT | `libaribcaption.txt` | [github.com/xqq/libaribcaption](https://github.com/xqq/libaribcaption) |
| libass | `f61db56` | ISC | `libass.txt` | [github.com/libass/libass](https://github.com/libass/libass) |
| libbluray | `f33a738` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [code.videolan.org/videolan/libbluray](https://code.videolan.org/videolan/libbluray) |
| libdvdcss | `811ce97` | GPL-2.0-or-later | `../LICENSE.GPL` | [code.videolan.org/videolan/libdvdcss](https://code.videolan.org/videolan/libdvdcss) |
| libdvdnav | `8147ccd` | GPL-2.0-or-later | `../LICENSE.GPL` | [code.videolan.org/videolan/libdvdnav](https://code.videolan.org/videolan/libdvdnav) |
| libdvdread | `0f30df5` | GPL-2.0-or-later | `../LICENSE.GPL` | [code.videolan.org/videolan/libdvdread](https://code.videolan.org/videolan/libdvdread) |
| libffi | `bc55386` | MIT | `libffi.txt` | [github.com/libffi/libffi](https://github.com/libffi/libffi) |
| libiconv | `b5a1735` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [git.savannah.gnu.org/git/libiconv](https://git.savannah.gnu.org/git/libiconv) |
| libjxl | `e47d2a2` | BSD-3-Clause | `libjxl.txt`, `Highway.txt` | [github.com/libjxl/libjxl](https://github.com/libjxl/libjxl) |
| libogg | `06a5e02` | BSD-3-Clause | `libogg.txt` | [github.com/xiph/ogg](https://github.com/xiph/ogg) |
| libopenmpt | `3ee3c80` | BSD-3-Clause | `libopenmpt.txt` | [github.com/OpenMPT/openmpt](https://github.com/OpenMPT/openmpt) |
| libplacebo | `275f7de` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [code.videolan.org/videolan/libplacebo](https://code.videolan.org/videolan/libplacebo) |
| libpng | `0b08768` | libpng-2.0 | `libpng.txt` | [github.com/glennrp/libpng](https://github.com/glennrp/libpng) |
| libpsl | `620d51d` | MIT | `libpsl.txt` | [github.com/rockdaboot/libpsl](https://github.com/rockdaboot/libpsl) |
| librist | `47ad551` | BSD-2-Clause | `librist.txt` | [code.videolan.org/rist/librist](https://code.videolan.org/rist/librist) |
| libsamplerate | `0844c20` | BSD-2-Clause | `libsamplerate.txt` | [github.com/libsndfile/libsamplerate](https://github.com/libsndfile/libsamplerate) |
| libsixel | git snapshot of 2026-11-04 | MIT | `libsixel.txt` | [github.com/saitoha/libsixel](https://github.com/saitoha/libsixel) |
| libssh | `9de02f3` | LGPL-2.1-or-later | `../LICENSE.LGPL`, `libssh.txt` | [gitlab.com/libssh/libssh-mirror](https://gitlab.com/libssh/libssh-mirror) |
| libudfread | `b0bc695` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [code.videolan.org/videolan/libudfread](https://code.videolan.org/videolan/libudfread) |
| libunibreak | `f8172fe` | Zlib | `libunibreak.txt` | [github.com/adah1972/libunibreak](https://github.com/adah1972/libunibreak) |
| libva | `f052e98` | MIT | `libva.txt` | [github.com/intel/libva](https://github.com/intel/libva) |
| libvmaf | `f712fa7` | BSD-2-Clause-Patent | `libvmaf.txt` | [github.com/Netflix/vmaf](https://github.com/Netflix/vmaf) |
| libvorbis | `1b75110` | BSD-3-Clause | `libvorbis.txt` | [github.com/xiph/vorbis](https://github.com/xiph/vorbis) |
| libvpx | `900b2a5` | BSD-3-Clause | `libvpx.txt` | [chromium.googlesource.com/webm/libvpx](https://chromium.googlesource.com/webm/libvpx) |
| libwebp | `1844042` | BSD-3-Clause | `libwebp.txt` | [chromium.googlesource.com/webm/libwebp](https://chromium.googlesource.com/webm/libwebp) |
| libxml2 | `c79c961` | MIT | `libxml2.txt` | [github.com/GNOME/libxml2](https://github.com/GNOME/libxml2) |
| Lilv | `4b8f300` | ISC | `Lilv.txt` | [github.com/lv2/lilv](https://github.com/lv2/lilv) |
| Little CMS | `1112313` | MIT | `Little-CMS.txt` | [github.com/mm2/Little-CMS](https://github.com/mm2/Little-CMS) |
| LuaJIT | `ea9eb7e` | MIT | `LuaJIT.txt` | [github.com/LuaJIT/LuaJIT](https://github.com/LuaJIT/LuaJIT) |
| LV2 | `3c57dae` | ISC | `LV2.txt` | [github.com/lv2/lv2](https://github.com/lv2/lv2) |
| Mbed TLS | v4.2.0 | Apache-2.0 or GPL-2.0-or-later | `Apache-2.0.txt` | [github.com/ARMmbed/mbedtls](https://github.com/ARMmbed/mbedtls) |
| MuJS | the Meson wrap's | ISC | `MuJS.txt` | [github.com/ArtifexSoftware/mujs](https://github.com/ArtifexSoftware/mujs) |
| nghttp2 | `3baf956` | MIT | `nghttp2.txt` | [github.com/nghttp2/nghttp2](https://github.com/nghttp2/nghttp2) |
| nghttp3 | `ac11a45` | MIT | `nghttp3.txt` | [github.com/ngtcp2/nghttp3](https://github.com/ngtcp2/nghttp3) |
| ngtcp2 | `20da63d` | MIT | `ngtcp2.txt` | [github.com/ngtcp2/ngtcp2](https://github.com/ngtcp2/ngtcp2) |
| OpenAPV | `b4ff698` | BSD-3-Clause | `OpenAPV.txt` | [github.com/AcademySoftwareFoundation/openapv](https://github.com/AcademySoftwareFoundation/openapv) |
| OpenCL ICD loader | `5192c84` | Apache-2.0 | `Apache-2.0.txt` | [github.com/KhronosGroup/OpenCL-ICD-Loader](https://github.com/KhronosGroup/OpenCL-ICD-Loader) |
| opencore-amr | `7dba8c3` | Apache-2.0 | `Apache-2.0.txt` | [git.code.sf.net/p/opencore-amr/code](https://git.code.sf.net/p/opencore-amr/code) |
| OpenH264 | `1bca623` | BSD-2-Clause | `OpenH264.txt` | [github.com/cisco/openh264](https://github.com/cisco/openh264) |
| OpenJPEG | `8314119` | BSD-2-Clause | `OpenJPEG.txt` | [github.com/uclouvain/openjpeg](https://github.com/uclouvain/openjpeg) |
| OpenSSL | 3.6.5 | Apache-2.0 | `Apache-2.0.txt` | [github.com/openssl/openssl](https://github.com/openssl/openssl) |
| Opus | `a8b2545` | BSD-3-Clause | `Opus.txt` | [github.com/xiph/opus](https://github.com/xiph/opus) |
| PCRE2 | `be940c4` | BSD-3-Clause | `PCRE2.txt` | [github.com/PCRE2Project/pcre2](https://github.com/PCRE2Project/pcre2) |
| Rubber Band | `e4296ac` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/breakfastquay/rubberband](https://github.com/breakfastquay/rubberband) |
| SDL 2 | `8acf7cf` | Zlib | `SDL-2.txt` | [github.com/libsdl-org/SDL](https://github.com/libsdl-org/SDL) |
| Serd | `b621b0b` | ISC | `Serd.txt` | [github.com/drobilla/serd](https://github.com/drobilla/serd) |
| shaderc | `2737994` | Apache-2.0 | `Apache-2.0.txt`, `glslang.txt` | [github.com/google/shaderc](https://github.com/google/shaderc) |
| Snappy | `9466064` | BSD-3-Clause | `Snappy.txt` | [github.com/google/snappy](https://github.com/google/snappy) |
| Sord | `4b5232b` | ISC | `Sord.txt` | [github.com/drobilla/sord](https://github.com/drobilla/sord) |
| SoXR | `945b592` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [git.code.sf.net/p/soxr/code](https://git.code.sf.net/p/soxr/code) |
| SPIRV-Cross | `300681b` | Apache-2.0 | `Apache-2.0.txt` | [github.com/KhronosGroup/SPIRV-Cross](https://github.com/KhronosGroup/SPIRV-Cross) |
| Sratom | `9e8ee84` | ISC | `Sratom.txt` | [github.com/lv2/sratom](https://github.com/lv2/sratom) |
| SRT | `9f23902` | MPL-2.0 | `MPL-2.0.txt` | [github.com/Haivision/srt](https://github.com/Haivision/srt) |
| subrandr | git snapshot of 2026-11-04 | MPL-2.0 | `MPL-2.0.txt` | [github.com/afishhh/subrandr](https://github.com/afishhh/subrandr) |
| SVT-AV1 | `f2c3fb7` | BSD-3-Clause-Clear | `SVT-AV1.txt` | [gitlab.com/AOMediaCodec/SVT-AV1](https://gitlab.com/AOMediaCodec/SVT-AV1) |
| Theora | `28fd5ec` | BSD-3-Clause | `Theora.txt` | [github.com/xiph/theora](https://github.com/xiph/theora) |
| TwoLAME | `6fced85` | LGPL-2.1-or-later | `../LICENSE.LGPL` | [github.com/njh/twolame](https://github.com/njh/twolame) |
| uavs3d | `0e20d2c` | BSD-3-Clause | `uavs3d.txt` | [github.com/uavs3/uavs3d](https://github.com/uavs3/uavs3d) |
| uchardet | 0.0.8 | MPL-1.1 or GPL-2.0-or-later or LGPL-2.1-or-later | `../LICENSE.GPL` | [gitlab.freedesktop.org/uchardet/uchardet](https://gitlab.freedesktop.org/uchardet/uchardet) |
| vid.stab | `e2445c4` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/georgmartius/vid.stab](https://github.com/georgmartius/vid.stab) |
| Vulkan shim loader | `65b3936` | MIT | `Vulkan-shim-loader.txt` | [github.com/BtbN/Vulkan-Shim-Loader](https://github.com/BtbN/Vulkan-Shim-Loader) |
| VVenC | `0e7508b` | BSD-3-Clause-Clear | `VVenC.txt` | [github.com/fraunhoferhhi/vvenc](https://github.com/fraunhoferhhi/vvenc) |
| x264 | `0480cb0` | GPL-2.0-or-later | `../LICENSE.GPL` | [code.videolan.org/videolan/x264](https://code.videolan.org/videolan/x264) |
| x265 | `5143a2a` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/Multicorewareinc/x265](https://github.com/Multicorewareinc/x265) |
| xavs2 | `eae1e8b` | GPL-2.0-or-later | `../LICENSE.GPL` | [github.com/pkuvcl/xavs2](https://github.com/pkuvcl/xavs2) |
| Xvid | r2204 | GPL-2.0-or-later | `../LICENSE.GPL` | [svn.xvid.org/trunk/xvidcore](https://svn.xvid.org/trunk/xvidcore) |
| xxHash | `61fd0fe` | BSD-2-Clause | `xxHash.txt` | [github.com/Cyan4973/xxHash](https://github.com/Cyan4973/xxHash) |
| XZ Utils (liblzma) | `299eb5c` | 0BSD | `XZ-Utils.txt` | [github.com/tukaani-project/xz](https://github.com/tukaani-project/xz) |
| ZeroMQ | `4649337` | MPL-2.0 | `MPL-2.0.txt` | [github.com/zeromq/libzmq](https://github.com/zeromq/libzmq) |
| zimg | `67e0603` | WTFPL | `zimg.txt` | [github.com/sekrit-twc/zimg](https://github.com/sekrit-twc/zimg) |
| Zix | `17d6323` | ISC | `Zix.txt` | [github.com/drobilla/zix](https://github.com/drobilla/zix) |
| zlib | `9d314c3` | Zlib | `zlib.txt` | [github.com/madler/zlib](https://github.com/madler/zlib) |
| Zstandard | `49cf517` | BSD-3-Clause or GPL-2.0 | `Zstandard.txt` | [github.com/facebook/zstd](https://github.com/facebook/zstd) |
| ZVBI | `34bb6f6` | LGPL-2.0-or-later | `../LICENSE.LGPL` | [github.com/zapping-vbi/zvbi](https://github.com/zapping-vbi/zvbi) |
| GCC runtime (libgcc, libstdc++, libgomp) | 16.2.0 (crosstool-NG) | GPL-3.0 with the GCC Runtime Library Exception | `GCC-COPYING.RUNTIME.txt`, `GPL-3.0.txt` | [gcc-mirror/gcc](https://github.com/gcc-mirror/gcc) |
| mingw-w64 runtime and winpthreads | `7213d71` | the runtime's own notices (public domain, ZPL-2.1, BSD); MIT and BSD-3-Clause | `mingw-w64-runtime.txt`, `winpthreads-COPYING.txt` | [mingw-w64](https://www.mingw-w64.org/) |

Only headers of these are used: AMF, AviSynth+, frei0r, NVIDIA's codec headers, OpenCL, VapourSynth and Vulkan.

**Corresponding source (GPL).** mpv, FFmpeg (both builds), the GCC runtime and several of mpv's libraries are GPL; others (libiconv, FriBidi, libplacebo, ...) are LGPL. Madoyomi redistributes these binaries unmodified, and the tables link the source of each at the version in the build. mpv's build script fetches a few libraries at their newest commit, so for those the source link is the project, not an exact commit. Each release links the sources instead of attaching an archive of them: its text names each bundled program with its source and points here, at the release's tag. Madoyomi's own source, with the Suwayomi-Server fork (MPL-2.0), is the release's tag in this repo (public from the first published release on).

## Not committed

Upstream's Noto fonts (SIL Open Font License 1.1) and test images are restored by `tools/fetch-upstream-assets.ps1` and are not in git (see [server/UPSTREAM.md](server/UPSTREAM.md)).
