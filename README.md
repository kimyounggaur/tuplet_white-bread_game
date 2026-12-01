# 잇단음표 식빵 공방

음악이론 학습용 모바일 웹 게임입니다. 식빵의 길이로 음표 길이를 읽고 같은 크기로 나누면서 일반 분할과 잇단음표를 구별합니다.

## 실행

정적 웹 서버에서 `index.html`을 엽니다. `assets/`, `vendor/`, `src/workshop3d.js`를 함께 배포합니다. 첫 손짓에서 소리가 허용됩니다. 기록은 브라우저와 기기 안에 남습니다.

공방 배경과 타이머, 도구는 제작한 3D 모델의 렌더를 사용합니다. 첫 화면의 **공방 둘러보기**에서 GLB 모델 27종을 회전·확대할 수 있습니다. 3D 모듈과 모델은 이 버튼을 누를 때 불러옵니다. WebGL을 사용할 수 없는 기기에서는 미리보기를 표시합니다.

- `index.html#test`에서 자가검사 51개를 확인할 수 있습니다.
- `#d3-02`로 특정 주문, `#S2`로 발견 장면을 바로 열 수 있습니다. 이 경로에서 한 영업은 기록에 반영되지 않습니다.

## 개발

`src/`에서 수정한 다음 Node.js로 `node tools/build.mjs`를 실행합니다. 게임 본체 HTML은 이 명령으로 생성되며, 3D 보기 모듈은 `src/workshop3d.js`입니다. `vendor/three/`에는 MIT 라이선스의 Three.js 0.180.0과 GLTFLoader, OrbitControls를 포함합니다.

`tools/check.mjs`와 `tools/progress.mjs`는 Playwright와 Chromium을 사용할 수 있는 환경에서 실행하는 브라우저 점검입니다. 브라우저 바이너리는 `CHROME` 환경변수로 지정할 수 있습니다.

구현 단계와 검증 범위는 [게이트 보고서](docs/slice-gate-report.md)에 있습니다.
