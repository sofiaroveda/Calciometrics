from pipeline.table_backtest import score


def test_score_counts_champion_top4_relegation_and_places_off():
    actual = {f"T{i}": i for i in range(1, 21)}  # T1 champions ... T20 last
    perfect = [f"T{i}" for i in range(1, 21)]
    result = score(perfect, actual)
    assert result["champion"] == 1 and result["top4"] == 4 and result["relegated"] == 3
    assert result["position_error"] == 0 and result["within_2"] == 20

    swapped = perfect.copy()
    swapped[0], swapped[4] = swapped[4], swapped[0]  # T5 predicted champions, T1 predicted 5th
    result = score(swapped, actual)
    assert result["champion"] == 0 and result["top4"] == 3
    assert result["position_error"] == (4 + 4) / 20
