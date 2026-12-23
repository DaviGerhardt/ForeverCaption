// node release/motor/ajustar.js <pasta do whisper.cpp>
// O motor e o servidor do whisper.cpp (MIT) com dois cuidados a mais:
//  1. escolhe sozinho a melhor placa (dedicada antes da integrada, a de mais memoria primeiro);
//  2. fecha junto com o painel: se o Premiere fechar ou travar, a entrada (stdin) acaba e ele sai.
const fs = require('fs'), path = require('path'), f = path.join(process.argv[2], 'examples/server/server.cpp');
let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); if (s.includes('forevercaption')) { console.log('ja ajustado'); process.exit(0); }
const put = (old, neu) => { if (s.split(old).length !== 2) throw new Error('o whisper.cpp mudou, conferir: ' + old.slice(0, 60)); s = s.replace(old, () => neu); };
put('int main(int argc, char ** argv) {\n    ggml_backend_load_all();\n', `// forevercaption
static int fc_best_gpu() {
    int cnt = 0, best = 0; double score = -1;
    for (size_t i = 0; i < ggml_backend_dev_count(); ++i) {
        ggml_backend_dev_t d = ggml_backend_dev_get(i);
        const auto t = ggml_backend_dev_type(d);
        if (t != GGML_BACKEND_DEVICE_TYPE_GPU && t != GGML_BACKEND_DEVICE_TYPE_IGPU) continue;
        size_t mfree = 0, total = 0; ggml_backend_dev_memory(d, &mfree, &total);
        const double sc = (t == GGML_BACKEND_DEVICE_TYPE_GPU ? 1e6 : 0) + total / 1048576.0;
        fprintf(stderr, "fc:gpu %d|%s|%s|%zu\\n", cnt, t == GGML_BACKEND_DEVICE_TYPE_GPU ? "dedicada" : "integrada", ggml_backend_dev_description(d), total / 1048576);
        if (sc > score) { score = sc; best = cnt; }
        cnt++;
    }
    fprintf(stderr, "fc:usa %d\\n", cnt ? best : -1); fflush(stderr);
    return best;
}
int main(int argc, char ** argv) {
    std::thread([] { char b[64]; while (fread(b, 1, sizeof b, stdin) > 0) {} std::_Exit(0); }).detach();
    ggml_backend_load_all();
`);
put('    cparams.gpu_device = params.gpu_device;\n', '    cparams.gpu_device = params.use_gpu ? fc_best_gpu() : 0;\n');
fs.writeFileSync(f, s); console.log('ajustado');
