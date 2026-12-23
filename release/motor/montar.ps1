# Monta o motor (whisper.cpp) para Windows em extension\motor: um com Vulkan (NVIDIA, AMD e Intel) e um so com o processador.
# Precisa de Visual Studio C++, CMake, Git, Node e do Vulkan SDK (VULKAN_SDK).
param([string]$Tag = "v1.9.6", [string]$Work = "$env:RUNNER_TEMP\motor")
$ErrorActionPreference = "Stop"
$raiz = Split-Path (Split-Path $PSScriptRoot); $out = Join-Path $raiz "extension\motor"; $src = Join-Path $Work "whisper.cpp"
New-Item -ItemType Directory -Force -Path $out, $Work | Out-Null
if (!(Test-Path $src)) { git clone -q --depth 1 --branch $Tag https://github.com/ggml-org/whisper.cpp $src; if ($LASTEXITCODE) { throw "git clone" } }
node (Join-Path $PSScriptRoot "ajustar.js") $src; if ($LASTEXITCODE) { throw "ajustar.js" }
foreach ($v in @(@("forevercaption-motor.exe", "vk", "ON"), @("forevercaption-motor-cpu.exe", "cpu", "OFF"))) {
  $b = Join-Path $Work $v[1]
  cmake -S $src -B $b -A x64 -DBUILD_SHARED_LIBS=OFF -DCMAKE_POLICY_DEFAULT_CMP0091=NEW -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded -DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_OPENMP=OFF "-DGGML_VULKAN=$($v[2])" -DWHISPER_BUILD_TESTS=OFF
  if ($LASTEXITCODE) { throw "cmake $($v[0])" }
  cmake --build $b --config Release --target whisper-server --parallel; if ($LASTEXITCODE) { throw "build $($v[0])" }
  Copy-Item (Join-Path $b "bin\Release\whisper-server.exe") (Join-Path $out $v[0]) -Force
}
Copy-Item (Join-Path $src "LICENSE") (Join-Path $out "LICENCA-whisper.cpp.txt") -Force
Get-ChildItem $out | Format-Table Name, Length
