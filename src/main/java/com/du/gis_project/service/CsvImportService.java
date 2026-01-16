package com.du.gis_project.service;

import com.du.gis_project.domain.dto.RiskPointDto;
import com.du.gis_project.domain.entity.RiskType;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
public class CsvImportService {

    // 동별 대표 좌표 매핑 (인구 데이터용으로만 사용)
    private static final Map<String, double[]> DONG_COORDS = new HashMap<>() {{
        // 수정구
        put("신흥1동", new double[]{37.442, 127.141}); put("신흥2동", new double[]{37.447, 127.150});
        put("신흥3동", new double[]{37.441, 127.146}); put("태평1동", new double[]{37.442, 127.129});
        put("태평2동", new double[]{37.445, 127.133}); put("태평3동", new double[]{37.441, 127.133});
        put("태평4동", new double[]{37.448, 127.138}); put("수진1동", new double[]{37.440, 127.132});
        put("수진2동", new double[]{37.437, 127.129}); put("단대동", new double[]{37.452, 127.156});
        put("산성동", new double[]{37.458, 127.151}); put("양지동", new double[]{37.453, 127.161});
        put("복정동", new double[]{37.464, 127.131}); put("위례동", new double[]{37.472, 127.142});
        put("신촌동", new double[]{37.466, 127.098}); put("고등동", new double[]{37.427, 127.085});
        put("시흥동", new double[]{37.417, 127.091});

        // 중원구
        put("성남동", new double[]{37.437, 127.132}); put("중앙동", new double[]{37.441, 127.149});
        put("금광1동", new double[]{37.446, 127.168}); put("금광2동", new double[]{37.449, 127.163});
        put("은행1동", new double[]{37.454, 127.161}); put("은행2동", new double[]{37.458, 127.165});
        put("상대원1동", new double[]{37.441, 127.181}); put("상대원2동", new double[]{37.446, 127.175});
        put("상대원3동", new double[]{37.435, 127.176}); put("하대원동", new double[]{37.430, 127.151});
        put("도촌동", new double[]{37.419, 127.161});

        // 분당구
        put("분당동", new double[]{37.369, 127.139}); put("수내1동", new double[]{37.378, 127.114});
        put("수내2동", new double[]{37.372, 127.121}); put("수내3동", new double[]{37.365, 127.125});
        put("정자동", new double[]{37.361, 127.112}); put("정자1동", new double[]{37.363, 127.106});
        put("정자2동", new double[]{37.357, 127.112}); put("정자3동", new double[]{37.351, 127.115});
        put("서현1동", new double[]{37.382, 127.128}); put("서현2동", new double[]{37.376, 127.136});
        put("이매1동", new double[]{37.398, 127.127}); put("이매2동", new double[]{37.404, 127.123});
        put("야탑1동", new double[]{37.411, 127.129}); put("야탑2동", new double[]{37.408, 127.121});
        put("야탑3동", new double[]{37.415, 127.142}); put("금곡동", new double[]{37.350, 127.103});
        put("구미동", new double[]{37.344, 127.115}); put("구미1동", new double[]{37.340, 127.110});
        put("판교동", new double[]{37.393, 127.094}); put("삼평동", new double[]{37.402, 127.111});
        put("백현동", new double[]{37.391, 127.112}); put("운중동", new double[]{37.391, 127.067});
    }};

    public List<RiskPointDto> readCsv(String type) {
        List<RiskPointDto> list = new ArrayList<>();

        // 파일명 매핑: light -> streetlight3 (가장 최신 파일 사용)
        String realFileName = type;
        if (type.equals("light")) realFileName = "streetlight";

        String path = "static/data/" + realFileName + ".csv";

        try (BufferedReader br = new BufferedReader(new InputStreamReader(
                new ClassPathResource(path).getInputStream(), StandardCharsets.UTF_8))) {

            String line;
            // 첫 번째 줄(헤더) 읽어서 컬럼 위치 파악하기
            String headerLine = br.readLine();
            String[] headers = headerLine.split(",");

            // 헤더 위치 찾기 (자동 탐지)
            int latIdx = -1, lonIdx = -1, weightIdx = -1;

            for(int i=0; i<headers.length; i++) {
                String h = headers[i].replace("\"", "").trim().toLowerCase();
                if(h.equals("latitude") || h.equals("lat") || h.equals("y") || h.equals("위도")) latIdx = i;
                else if(h.equals("longitude") || h.equals("lon") || h.equals("x") || h.equals("경도")) lonIdx = i;
                else if(h.equals("weight") || h.equals("가중치")) weightIdx = i;
            }

            // 만약 헤더를 못 찾았으면 수동 매핑 (비상용)
            if (type.equals("police")) { latIdx = 1; lonIdx = 0; weightIdx = 14; }
            else if (type.equals("cctv")) { latIdx = 9; lonIdx = 10; weightIdx = 12; }
            else if (realFileName.contains("streetlight")) { latIdx = 6; lonIdx = 7; weightIdx = 8; } // streetlight3 기준

            while ((line = br.readLine()) != null) {
                if (line.trim().isEmpty()) continue;

                // 쉼표로 자르기 (따옴표 안 쉼표 무시 정규식)
                String[] cols = line.split(",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)", -1);

                // 따옴표 제거
                for (int i = 0; i < cols.length; i++) {
                    cols[i] = cols[i].replace("\"", "").trim();
                }

                try {
                    // 1. 인구 데이터 (좌표가 없어서 동 이름으로 매핑)
                    if (type.equals("population")) {
                        String dongName = cols[1]; // 동 이름
                        double[] coords = DONG_COORDS.getOrDefault(dongName, new double[]{37.444, 127.138}); // 기본값

                        // 인구수(cols[2])를 숫자로 변환
                        String popStr = cols[2].replaceAll("[^0-9]", ""); // 숫자만 남기기
                        double population = Double.parseDouble(popStr);

                        list.add(RiskPointDto.builder()
                                .latitude(coords[0])
                                .longitude(coords[1])
                                .weight(population)
                                .type(RiskType.POPULATION)
                                .build());
                    }
                    // 2. 나머지 (가로등, CCTV, 경찰서) - 실제 좌표 사용
                    else {
                        // 좌표값이 비어있거나 이상하면 건너뛰기
                        if(cols[latIdx].isEmpty() || cols[lonIdx].isEmpty()) continue;

                        double lat = Double.parseDouble(cols[latIdx]);
                        double lon = Double.parseDouble(cols[lonIdx]);
                        double weight = (weightIdx != -1 && cols.length > weightIdx)
                                ? Double.parseDouble(cols[weightIdx]) : 0.5;

                        RiskType rType = RiskType.STREET_LIGHT;
                        if(type.equals("cctv")) rType = RiskType.CCTV;
                        else if(type.equals("police")) rType = RiskType.POLICE;

                        list.add(RiskPointDto.builder()
                                .latitude(lat)
                                .longitude(lon)
                                .weight(weight)
                                .type(rType).build());
                    }

                } catch (Exception e) {
                    // 숫자 변환 실패 등 에러 발생 시 해당 줄만 무시하고 계속 진행
                    continue;
                }
            }
        } catch (Exception e) {
            System.err.println("파일 읽기 에러 (" + type + "): " + e.getMessage());
        }
        return list;
    }

}