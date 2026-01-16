const VWORLD_KEY = 'EDB026CB-B7E9-3EF4-A458-ACE66F5B45D0'; // 본인 키 사용

// 1. 기본 배경 지도 (VWorld)
const vworldLayer = new ol.layer.Tile({
    source: new ol.source.XYZ({
        url: `https://api.vworld.kr/req/wmts/1.0.0/${VWORLD_KEY}/Base/{z}/{y}/{x}.png`
    })
});

// 2. 지도 생성
const map = new ol.Map({
    target: 'map',
    layers: [vworldLayer],
    view: new ol.View({
        center: ol.proj.fromLonLat([127.1000, 37.4000]), // 성남시 중심
        zoom: 13
    })
});

// ==========================================
// 3. [기능 1] 종합 히트맵 (안전/위험 구역)
// ==========================================
// 종합 히트맵 레이어 설정
// const heatmapSource = new ol.source.Vector();
// const heatmapLayer = new ol.layer.Heatmap({
//     source: heatmapSource,
//     blur: 25,       // 부드러운 효과 (숫자가 클수록 더 번짐)
//     radius: 16,     // 점의 크기
//     opacity: 0.6,   // 지도와 겹쳐 보일 투명도
//
//     // [색상 설정] 0(안전)일 때 파란색, 1(위험)일 때 빨간색
//     // 순서: 파랑(Safe) -> 청록 -> 초록 -> 노랑 -> 주황 -> 빨강(Danger)
//     gradient: ['#ff0000', '#ffae00', '#ffff00', '#00ff00', '#00ffff', '#0000ff'],
//
//     weight: function(feature) {
//         const w = feature.get('weight') || 0;
//         return 1 - w;
//     },
//
//     visible: false,
//         zIndex: 1
// });
// map.addLayer(heatmapLayer);
//
// // 히트맵 데이터를 가져와서 지도에 뿌리는 함수
// async function toggleHeatmap() {
//     if (heatmapLayer.getVisible()) {
//         heatmapLayer.setVisible(false);
//         return;
//     }
//
//     // 이미 데이터를 불러왔다면 다시 서버에 요청하지 않음
//     if (heatmapSource.getFeatures().length === 0) {
//         try {
//             const response = await fetch('/api/map/all'); // 우리가 만든 DB 통합 API
//             const dataList = await response.json();
//
//             const features = dataList.map(item => {
//                 if (!item.longitude || !item.latitude) return null;
//
//                 const feature = new ol.Feature({
//                     geometry: new ol.geom.Point(ol.proj.fromLonLat([item.longitude, item.latitude]))
//                 });
//
//                 // [핵심] DB의 weight 값을 feature에 심어줍니다.
//                 // 이 값이 위에서 설정한 weight 함수로 전달되어 색상을 결정합니다.
//                 feature.set('weight', item.weight);
//                 return feature;
//             }).filter(f => f !== null);
//
//             heatmapSource.addFeatures(features);
//             console.log("히트맵 가중치 데이터 적용 완료!");
//         } catch (error) {
//             console.error("데이터 로드 실패:", error);
//             alert("데이터를 불러오지 못했습니다.");
//         }
//     }
//     heatmapLayer.setVisible(true);
// }

// ========================================
// 격자 히트맵
// =========================================
const gridHeatmapSource = new ol.source.Vector();
const gridHeatmapLayer = new ol.layer.Heatmap({
    source: gridHeatmapSource,
    blur: 25,
    radius: 16,
    gradient: ['blue', 'green', 'red'], // 낮음 → 높음
    weight: f => f.get('weight'),
    visible: false
});
map.addLayer(gridHeatmapLayer);

window.toggleGridHeatmap= async function () {
    if (gridHeatmapLayer.getVisible()) {
        gridHeatmapLayer.setVisible(false);
        return;
    }

    if (gridHeatmapSource.getFeatures().length === 0) {
        const res = await fetch('/api/map/grid');
        const list = await res.json();

        const MAX_RISK = 1.0;     // 서버에서 나오는 최대 위험도
        const THRESHOLD = 0.35;  // 이 값 이하는 표시 안 함

        const features = list
            .filter(g => g.riskScore >= THRESHOLD)   // ✅ 임계값
            .map(g => {
                const f = new ol.Feature({
                    geometry: new ol.geom.Point(
                        ol.proj.fromLonLat([g.centerLng, g.centerLat])
                    )
                });

                // ✅ 정규화
                f.set('weight', Math.min(1, g.riskScore / MAX_RISK));
                return f;
            });

        gridHeatmapSource.addFeatures(features);
        console.log('종합 히트맵 적용 완료!', features.length);
    }

    gridHeatmapLayer.setVisible(true);
}
// ==========================================
// ✅ 격자 폴리곤 위험도 레이어 (최종)
// ==========================================

const gridSource = new ol.source.Vector();

const gridLayer = new ol.layer.Vector({
    source: gridSource,
    zIndex: 5,
    visible: false
});

map.addLayer(gridLayer);

// 위험도 → 색상 (파랑 기반)
function getRiskColor(risk) {
    if (risk >= 0.8) return 'rgba(220, 20, 60, 0.45)';   // 빨강
    if (risk >= 0.6) return 'rgba(255, 140, 0, 0.45)';  // 주황
    if (risk >= 0.4) return 'rgba(255, 215, 0, 0.45)';  // 노랑
    if (risk >= 0.2) return 'rgba(30, 144, 255, 0.45)'; // 진파랑
    return 'rgba(135, 206, 235, 0.45)';                 // 연파랑 (아주 안전)
}



// meter → 위경도 변환
function meterToLat(m) {
    return m / 111320;
}
function meterToLon(m) {
    return m / (111320 * Math.cos(37.4 * Math.PI / 180));
}

// 격자 사각형 생성
function createGridPolygon(lat, lng, stepMeter) {
    const half = stepMeter / 2;

    return [
        ol.proj.fromLonLat([lng - meterToLon(half), lat - meterToLat(half)]),
        ol.proj.fromLonLat([lng + meterToLon(half), lat - meterToLat(half)]),
        ol.proj.fromLonLat([lng + meterToLon(half), lat + meterToLat(half)]),
        ol.proj.fromLonLat([lng - meterToLon(half), lat + meterToLat(half)]),
        ol.proj.fromLonLat([lng - meterToLon(half), lat - meterToLat(half)])
    ];
}

// 격자 토글 함수
window.toggleGridPolygon = async function () {

    if (gridLayer.getVisible()) {
        gridLayer.setVisible(false);
        return;
    }

    if (gridSource.getFeatures().length === 0) {
        const res = await fetch('/api/map/grid');
        const list = await res.json();

        const STEP_METER = 200;

        const features = list.map(g => {
            const poly = new ol.geom.Polygon([
                createGridPolygon(g.centerLat, g.centerLng, STEP_METER)
            ]);

            const f = new ol.Feature({ geometry: poly });

            f.setStyle(new ol.style.Style({
                fill: new ol.style.Fill({
                    color: getRiskColor(g.riskScore)
                }),
                stroke: new ol.style.Stroke({
                    color: 'rgba(0,0,0,0.03)',
                    width: 0.3
                })
            }));

            return f;
        });

        gridSource.addFeatures(features);
        console.log('✅ 격자 폴리곤 로드 완료:', features.length);
    }

    gridLayer.setVisible(true);
};

// ==========================================
// 4. [기능 2] 개별 포인트 레이어 (CCTV, 가로등, 경찰서)
// ==========================================

// 점 스타일 정의
const pointStyles = {
    'streetlight': new ol.style.Style({
        image: new ol.style.Circle({
            radius: 6,
            fill: new ol.style.Fill({ color: '#FFD700' }), // 노란색
            stroke: new ol.style.Stroke({ color: '#fff', width: 1 })
        })
    }),
    'cctv': new ol.style.Style({
        image: new ol.style.Circle({
            radius: 5,
            fill: new ol.style.Fill({ color: '#FF4500' }), // 주황색
            stroke: new ol.style.Stroke({ color: '#fff', width: 1 })
        })
    }),
    'police': new ol.style.Style({
        image: new ol.style.Circle({
            radius: 7,
            fill: new ol.style.Fill({ color: '#1E90FF' }), // 파란색
            stroke: new ol.style.Stroke({ color: '#fff', width: 2 })
        })
    })
};

// 각 타입별 레이어 저장소
const layerMap = {};

// 초기화 함수: 레이어 껍데기를 미리 만들어둠
['streetlight', 'cctv', 'police'].forEach(type => {
    const source = new ol.source.Vector();
    const layer = new ol.layer.Vector({
        source: source,
        style: pointStyles[type],
        visible: true,
        zIndex: 20
    });
    map.addLayer(layer);
    layerMap[type] = source; // 나중에 데이터를 넣었다 뺐다 하기 위해 source 저장
});

async function togglePoints(type) {
    // 1. 'light'라고 오면 'streetlight'로 이름 고쳐주기
    const realType = (type === 'light') ? 'streetlight' : type;
    const source = layerMap[realType];

    // 2. 이미 켜져 있으면 -> 끄기 (지우기)
    if (source.getFeatures().length > 0) {
        source.clear();
        return;
    }

    // 3. 꺼져 있으면 -> 가져와서 점 찍기
    try {
        const response = await fetch(`/api/map/${realType}`);
        const dataList = await response.json();

        console.log(dataList[0]);

        console.log(`[${realType}] 서버에서 받은 데이터 개수: ${dataList.length}개`);

        const features = dataList.map(item => {
            // CSV 파일 헤더 이름(Latitude, Longitude)으로 찾기
            const lat = item.Latitude || item.latitude;  // 대문자 혹은 소문자
            const lon = item.Longitude || item.longitude; // 대문자 혹은 소문자

            // 값이 없거나 숫자가 아니면 무시
            if (!lat || !lon) return null;

            return new ol.Feature({
                geometry: new ol.geom.Point(ol.proj.fromLonLat([parseFloat(lon), parseFloat(lat)]))
            });
        }).filter(f => f !== null);

        source.addFeatures(features);
        console.log(`[${realType}] 지도에 점 찍기 완료: ${features.length}개`);

    } catch (error) {
        console.error("에러 발생:", error);
    }
}
// ===================
// 인구 제외 히트맵
// ===================
const noPopSource = new ol.source.Vector();
const noPopLayer = new ol.layer.Heatmap({
    source: noPopSource,
    blur: 25,
    radius: 15,
    opacity: 0.8,
    // 색상은 동일하게 (파랑-안전, 빨강-위험)
    gradient: ['#ff0000', '#ffae00', '#ffff00', '#00ff00', '#00ffff', '#0000ff'],
    weight: function(feature) {
        const w = feature.get('weight') || 0;
        return 1 - w;
    },

    visible: false,
    zIndex: 2 // 기존 히트맵보다 살짝 위로
});
map.addLayer(noPopLayer);

// 인구 제외 히트맵 토글 함수
async function toggleNoPopHeatmap() {
    // 1. 이미 켜져있으면 끈다
    if (noPopLayer.getVisible()) {
        noPopLayer.setVisible(false);
        return;
    }

    // 2. 다른 히트맵이 켜져있다면 혼동 방지를 위해 끈다 (선택사항)
    if (typeof heatmapLayer !== 'undefined') heatmapLayer.setVisible(false);

    // 3. 데이터가 없으면 서버(인구 제외 API)에서 가져온다
    if (noPopSource.getFeatures().length === 0) {
        try {
            console.log("인구 제외 히트맵 데이터 로딩 중...");
            const response = await fetch('/api/map/no-population');
            const dataList = await response.json();

            const features = dataList.map(item => {
                if (!item.longitude || !item.latitude) return null;
                const feature = new ol.Feature({
                    geometry: new ol.geom.Point(ol.proj.fromLonLat([item.longitude, item.latitude]))
                });
                feature.set('weight', item.weight);
                return feature;
            }).filter(f => f !== null);

            noPopSource.addFeatures(features);
            console.log("인구 제외 히트맵 적용 완료!");
        } catch (error) {
            console.error("데이터 로드 실패:", error);
            alert("데이터를 불러오지 못했습니다.");
        }
    }
    noPopLayer.setVisible(true);
}

// ===========================
// 인구 제외 격자
// ============================
// const noPopGridSource = new ol.source.Vector();
// const noPopGridLayer = new ol.layer.Heatmap({
//     source: noPopGridSource,
//     blur: 25,
//     radius: 16,
//     opacity: 0.7,
//     gradient: ['blue', 'green', 'yellow', 'red'], // 안전 → 위험
//     weight: f => f.get('weight'),
//     visible: false,
//     zIndex: 3
// });
//
// map.addLayer(noPopGridLayer);
// window.toggleNoPopGridHeatmap = async function () {
//
//     if (noPopGridLayer.getVisible()) {
//         noPopGridLayer.setVisible(false);
//         return;
//     }
//
//     if (noPopGridSource.getFeatures().length === 0) {
//         const res = await fetch('/api/map/grid-no-population');
//         const list = await res.json();
//
//         const MAX_RISK = 1.0;      // 서버 기준 최대 위험도
//         const MIN_VISIBLE = 0.15; // 이 값 이하는 아예 안 그림
//
//         const features = list
//             .filter(g => g.riskScore >= MIN_VISIBLE)
//             .map(g => {
//                 const f = new ol.Feature({
//                     geometry: new ol.geom.Point(
//                         ol.proj.fromLonLat([g.centerLng, g.centerLat])
//                     )
//                 });
//
//                 // ✅ 핵심: OpenLayers Heatmap은 0~1
//                 f.set('weight', Math.min(1, g.riskScore / MAX_RISK));
//                 return f;
//             });
//
//
//         noPopGridSource.addFeatures(features);
//         console.log('인구 제외 격자 히트맵 로드 완료', features.length);
//     }
//
//     noPopGridLayer.setVisible(true);
// };

// ==========================================
// 5. [기능 3] 주소 검색 및 클릭 이벤트
// ==========================================

// 검색 마커용 레이어
const markerSource = new ol.source.Vector();
const markerLayer = new ol.layer.Vector({
    source: markerSource,
    style: new ol.style.Style({
        image: new ol.style.Icon({
            src: 'img/marker.png', // 브이월드 기본 마커 아이콘
            anchor: [0.5, 1],
            scale: 0.7
        })
    }),
    zIndex: 10
});
map.addLayer(markerLayer);

async function searchAddress() {
    const addr = document.getElementById('searchAddr').value;
    if (!addr) return alert("주소를 입력하세요.");

    try {
        // VWorld 검색 API 프록시 호출
        const response = await fetch(`/api/map/search?query=${encodeURIComponent(addr)}`);
        const result = await response.json();

        if (result.response.status === "OK") {
            const item = result.response.result.items[0];
            const x = parseFloat(item.point.x);
            const y = parseFloat(item.point.y);

            // 지도 이동
            map.getView().animate({ center: [x, y], zoom: 16, duration: 800 });

            // 마커 찍기
            markerSource.clear();
            const feature = new ol.Feature({
                geometry: new ol.geom.Point([x, y]) // 검색 결과는 이미 EPSG:3857 좌표일 수 있음 (확인 필요)
                // 만약 EPSG:4326으로 온다면 ol.proj.fromLonLat([x, y]) 사용해야 함.
                // VWorld Search API 2.0은 crs 파라미터에 따라 다름. 여기선 crs=EPSG:3857로 호출했다고 가정.
            });
            // 좌표계 확인: 브이월드 API 호출 시 crs=EPSG:3857로 요청했으므로 변환 불필요
            // 만약 이상한 곳에 찍히면 [x, y] 대신 ol.proj.fromLonLat([x, y]) 시도해보세요.

            // 브이월드 검색결과(EPSG:3857) 그대로 사용
            feature.setGeometry(new ol.geom.Point([x, y]));
            markerSource.addFeature(feature);

        } else {
            alert("검색 결과가 없습니다.");
        }
    } catch (e) {
        console.error(e);
        alert("검색 중 오류 발생");
    }
}

// ==================
// 클릭 좌표?
// ==================
// 지도 클릭 이벤트 추가
map.on('click', async function (evt) {
    // 클릭한 좌표 (EPSG:3857)
    const coord3857 = evt.coordinate;

    // 위경도(EPSG:4326)로 변환
    const coord4326 = ol.proj.toLonLat(coord3857);

    const lon = coord4326[0];
    const lat = coord4326[1];

    console.log('위도:', lat, '경도:', lon);

    // 2단계: 주소 조회
    await fetchAddress(lat, lon);
});
async function fetchAddress(lat, lon) {
    try {
        const res = await fetch(`/api/map/reverse?lat=${lat}&lon=${lon}`);
        const data = await res.json();

        let address = '주소 정보 없음';

        if (data.response?.result?.length > 0) {
            address = data.response.result[0].text;
        }

        showPopup(lat, lon, address);
    } catch (e) {
        console.error(e);
    }
}
const popupEl = document.getElementById('popup');
const popupContent = document.getElementById('popup-content');

const popupOverlay = new ol.Overlay({
    element: popupEl,
    positioning: 'bottom-center',
    offset: [0, -12]
});
map.addOverlay(popupOverlay);

function showPopup(lat, lon, address) {
    popupContent.innerHTML = `
        <b>📍 위치 정보</b><br/>
        위도: ${lat.toFixed(6)}<br/>
        경도: ${lon.toFixed(6)}<br/>
        🛣 ${address}
    `;

    popupOverlay.setPosition(
        ol.proj.fromLonLat([lon, lat])
    );
}